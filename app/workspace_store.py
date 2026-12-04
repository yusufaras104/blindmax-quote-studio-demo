"""Server-only document repository, SQLite locally or Supabase REST when configured."""
import json, os, sqlite3, threading, urllib.request, urllib.error, http.client
from pathlib import Path
ROOT=Path(__file__).resolve().parent
ERROR_LOG=Path('/tmp/blindmax-storage-errors.log') if os.environ.get('VERCEL') else ROOT/'data/storage-errors.log'
LOCK=threading.RLock()

def settings():
    values={}
    env=ROOT/'data/studio.env'
    if not env.exists():env=Path.home()/'.config/blindmax/studio.env'
    if env.exists():
        for line in env.read_text().splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                k,v=line.split('=',1);values[k.strip()]=v.strip().strip('\"\'')
    for k in ['SUPABASE_URL','SUPABASE_SECRET_KEY','STUDIO_DB']:
        if os.environ.get(k):values[k]=os.environ[k]
    return values

def remote():
    if os.environ.get("STUDIO_DB"):return False
    cfg=settings()
    return bool(cfg.get('SUPABASE_URL') and cfg.get('SUPABASE_SECRET_KEY'))

def db():
    path=Path(settings().get('STUDIO_DB',ROOT/'data/workspace.sqlite3'));path.parent.mkdir(parents=True,exist_ok=True)
    conn=sqlite3.connect(path,timeout=15)
    conn.execute('CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY,kind TEXT NOT NULL,owner TEXT NOT NULL,payload TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)')
    return conn

def request(method,query='',body=None,endpoint='studio_documents'):
    cfg=settings();url=cfg['SUPABASE_URL'].rstrip('/')+'/rest/v1/'+endpoint+query
    key=cfg['SUPABASE_SECRET_KEY']
    headers={'apikey':key,'Content-Type':'application/json','Prefer':'return=representation'}
    if key.startswith('eyJ'):headers['Authorization']='Bearer '+key
    attempts=2 if method=='GET' else 1
    for attempt in range(attempts):
        req=urllib.request.Request(url,method=method,headers=headers,data=json.dumps(body).encode() if body is not None else None)
        try:
            with urllib.request.urlopen(req,timeout=12) as res:return json.load(res)
        except urllib.error.HTTPError as exc:
            if exc.code>=500 and attempt+1<attempts:continue
            try:
                detail=json.loads(exc.read());message=str(detail.get('message',''))[:250];code=str(detail.get('code',''))
            except Exception:message='';code=''
            with ERROR_LOG.open('a') as log:log.write(f'HTTP {exc.code} {endpoint} {code} {message}\n')
            if exc.code in [400,409] and endpoint=='rpc/studio_save_quote':raise ValueError('Kayıt başka bir oturumda değişmiş olabilir. Teklifi geçmişten yeniden açın; düzenlemelerinizi JSON ile saklayabilirsiniz.') from None
            raise ValueError('Supabase işlemi tamamlanamadı. Formunuz korunuyor; tekrar deneyin.') from None
        except (OSError,http.client.HTTPException,ValueError) as exc:
            if attempt+1<attempts:continue
            with ERROR_LOG.open('a') as log:log.write(type(exc).__name__+' '+endpoint+'\n')
            raise ValueError('Supabase bağlantısı kurulamadı. Yerel veriye sessiz geçiş yapılmadı; tekrar deneyin.') from None


def get(ident):
    if remote():
        from urllib.parse import quote
        rows=request('GET','?id=eq.'+quote(ident,safe='')+'&select=*');return unpack(rows[0]) if rows else None
    with db() as conn:row=conn.execute('SELECT id,kind,owner,payload,version FROM documents WHERE id=?',(ident,)).fetchone()
    return unpack(dict(zip(['id','kind','owner','payload','version'],row))) if row else None

def unpack(row):
    row=dict(row);row['payload']=json.loads(row['payload']) if isinstance(row['payload'],str) else row['payload'];return row

def listing(kind):
    if remote():
        from urllib.parse import quote
        result=[];offset=0
        while True:
            rows=request('GET','?kind=eq.'+quote(kind,safe='')+'&select=*&order=id&limit=1000&offset='+str(offset));result.extend(map(unpack,rows))
            if len(rows)<1000:return result
            offset+=1000
    with db() as conn:rows=conn.execute('SELECT id,kind,owner,payload,version FROM documents WHERE kind=?',(kind,)).fetchall()
    return [unpack(dict(zip(['id','kind','owner','payload','version'],r))) for r in rows]

def put(ident,kind,owner,payload,expected=None):
    """Compare-and-swap; zero means insert only. Never overwrite a concurrent revision."""
    with LOCK:
        old=get(ident)
        version=old['version'] if old else 0
        if expected is not None and version!=expected:raise ValueError('Bu kayıt başka bir oturumda değişti. Geçmişten yeniden açın; mevcut düzenlemenizi JSON olarak saklayabilirsiniz.')
        new=version+1
        if remote():
            from urllib.parse import quote
            row={'id':ident,'kind':kind,'owner':owner,'payload':payload,'version':new}
            if old:
                result=request('PATCH','?id=eq.'+quote(ident,safe='')+'&version=eq.'+str(version),row)
                if not result:raise ValueError('Eşzamanlı güncelleme var. Kaydı yeniden açın.')
            else:request('POST','',row)
        else:
            with db() as conn:
                if old:
                    cursor=conn.execute('UPDATE documents SET kind=?,owner=?,payload=?,version=? WHERE id=? AND version=?',(kind,owner,json.dumps(payload,ensure_ascii=False),new,ident,version))
                    if not cursor.rowcount:raise ValueError('Eşzamanlı güncelleme var. Kaydı yeniden açın.')
                else:conn.execute('INSERT INTO documents VALUES(?,?,?,?,?)',(ident,kind,owner,json.dumps(payload,ensure_ascii=False),new))
        return new

def delete(ident, expected=None):
    """Remove an expiring document; an expected version prevents stale deletion."""
    with LOCK:
        old=get(ident)
        if not old:return False
        if expected is not None and old['version']!=expected:return False
        if remote():
            from urllib.parse import quote
            result=request('DELETE','?id=eq.'+quote(ident,safe='')+'&version=eq.'+str(old['version']))
            return bool(result)
        with db() as conn:
            result=conn.execute('DELETE FROM documents WHERE id=? AND version=?',(ident,old['version']))
            return bool(result.rowcount)
