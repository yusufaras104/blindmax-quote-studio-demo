"""Username-based accounts, persistent sessions and server-enforced roles."""
import hashlib,hmac,secrets,time,uuid,re
from datetime import datetime,timezone
import workspace_store as store
ROOT_ADMIN='user:admin'

def now():return datetime.now(timezone.utc).isoformat(timespec='seconds')
def password_hash(password):
    if not isinstance(password,str) or not 8<=len(password)<=200:raise ValueError('Şifre 8–200 karakter olmalı.')
    salt=secrets.token_hex(16);return salt+':'+hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),310000).hex()
def verify(password,encoded):
    try:
        salt,digest=encoded.split(':');return hmac.compare_digest(digest,hashlib.pbkdf2_hmac('sha256',str(password).encode(),bytes.fromhex(salt),310000).hex())
    except (ValueError,TypeError):return False
def public(user):return {k:v for k,v in user.items() if k not in ['passwordHash']}
def audit(actor,action,target='',details=None):
    ident='event:'+uuid.uuid4().hex
    store.put(ident,'event',actor['id'] if actor else '',{'id':ident,'at':now(),'actor':actor['username'] if actor else 'system','action':action,'target':target,'details':details or {}})
def bootstrap(password):
    if store.get(ROOT_ADMIN):return
    user={'id':ROOT_ADMIN,'username':'admin','firstName':'','lastName':'','phone':'','email':'','role':'admin','active':True,'passwordHash':password_hash(password),'created':now()}
    store.put(ROOT_ADMIN,'user',ROOT_ADMIN,user,0)
    audit(user,'system.initialized')
def users():return [public(x['payload']) for x in store.listing('user')]
def login(username,password):
    found=next((x['payload'] for x in store.listing('user') if x['payload']['username']==str(username).lower().strip()),None)
    if not found or not found.get('active') or not verify(password,found['passwordHash']):raise PermissionError('Kullanıcı adı veya şifre hatalı.')
    token=secrets.token_urlsafe(40);ident='session:'+hashlib.sha256(token.encode()).hexdigest()
    store.put(ident,'session',found['id'],{'userId':found['id'],'expires':time.time()+8*3600,'authVersion':found.get('authVersion',0)},0)
    audit(found,'session.login');return token,public(found)
def session(token):
    if not token:return None
    row=store.get('session:'+hashlib.sha256(token.encode()).hexdigest())
    if not row or row['payload']['expires']<time.time():return None
    user=store.get(row['payload']['userId'])
    return public(user['payload']) if user and user['payload'].get('active') and row['payload'].get('authVersion',0)==user['payload'].get('authVersion',0) else None
def logout(token,user):
    ident='session:'+hashlib.sha256(token.encode()).hexdigest();row=store.get(ident)
    if row:store.put(ident,'session',row['owner'],{**row['payload'],'expires':0},row['version'])
    audit(user,'session.logout')
def require_admin(user):
    if user['role']!='admin':raise PermissionError('Bu işlem yalnızca yöneticilere açık.')
def edit_user(actor,body):
    require_admin(actor)
    ident=body.get('id');old=store.get(ident) if ident else None
    if ident and (not old or old['kind']!='user'):raise ValueError('Kullanıcı bulunamadı.')
    user=dict(old['payload']) if old else {'id':'user:'+uuid.uuid4().hex,'created':now()}
    username=str(body.get('username',user.get('username',''))).strip().lower()
    if not re.fullmatch(r'[a-z0-9_.-]{3,40}',username):raise ValueError('Kullanıcı adı 3–40 karakter: a-z, 0-9, nokta, alt çizgi veya tire.')
    if any(x['username']==username and x['id']!=user['id'] for x in users()):raise ValueError('Kullanıcı adı zaten kullanılıyor.')
    for key in ['firstName','lastName','phone','email']:user[key]=str(body.get(key,user.get(key,'')))[:300]
    user['username']=username;user['role']='admin' if body.get('role',user.get('role'))=='admin' else 'user';user['active']=body.get('active',user.get('active',True)) is True
    if user['id']==ROOT_ADMIN and (username!='admin' or user['role']!='admin' or not user['active']):raise ValueError('Ana admin hesabı kapatılamaz, yeniden adlandırılamaz veya yetkisi kaldırılamaz.')
    if body.get('password'):
        user['passwordHash']=password_hash(body['password']);user['authVersion']=user.get('authVersion',0)+1
    elif not old:raise ValueError('Yeni kullanıcı için şifre gerekli.')
    store.put(user['id'],'user',user['id'],user,old['version'] if old else 0)
    audit(actor,'user.updated' if old else 'user.created',user['id'],{'role':user['role'],'active':user['active']});return public(user)
