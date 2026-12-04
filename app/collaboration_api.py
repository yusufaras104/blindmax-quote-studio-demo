"""Authenticated workspace endpoints. All role/ownership decisions stay on server."""
import json,uuid,time,hashlib,re,threading
import accounts as auth
import workspace_store as store
import feature_api as features
from domain import normalize_quote,default_quote,TR_TERMS,calculate

def allowed(user,row):return row and row['kind']=='quote' and (user['role']=='admin' or row['owner']==user['id'])
def quote_row(user,ident):
    row=store.get('quote:'+ident)
    if not allowed(user,row):raise PermissionError('Bu teklife erişim yetkiniz yok veya teklif bulunamadı.')
    return row

def _audit_open(user,ident,number,customer):
    try:auth.audit(user,'quote.opened',ident,{'number':number,'customer':customer})
    except Exception:pass

def list_quotes(user,query=''):
    query=query.casefold();result=[]
    for row in store.listing('quote'):
        if not allowed(user,row):continue
        q=row['payload']['quote'];record={**row['payload'],'id':q['id'],'number':q['meta']['number'],'customer':q['customer']['name'],'version':row['version'],'owner':row['owner']};record.pop('quote')
        record['date']=q['meta']['date']
        record['currency']=q['meta']['currency'];calc=calculate(q);record['total']=calc['total'] if calc['complete'] else None
        if not query or query in json.dumps([record['number'],record['customer'],record['date'],record['ownerName']],ensure_ascii=False).casefold():result.append(record)
    return sorted(result,key=lambda r:r['updated'],reverse=True)

def save_quote(user,body):
    q=normalize_quote(body.get('quote',body));ident=q.get('id') or uuid.uuid4().hex
    old=store.get('quote:'+ident)
    if old and not allowed(user,old):raise PermissionError('Başka bir kullanıcının teklifini değiştiremezsiniz.')
    if old and body.get('version') is None:raise ValueError('Teklif sürümü eksik. Geçmişten yeniden açın.')
    q['id']=ident;owner=old['owner'] if old else user['id'];stamp=auth.now()
    payload={'quote':q,'updated':stamp,'updatedBy':user['username'],'ownerName':old['payload']['ownerName'] if old else user['username']}
    expected=body.get('version',0)
    revision={'quoteId':ident,'version':expected+1,**payload}
    revision_id='revision:'+ident+':'+str(expected+1).zfill(8)
    if store.remote():
        version=store.request('POST','',{'p_id':'quote:'+ident,'p_owner':owner,'p_payload':payload,'p_expected':expected,'p_revision_id':revision_id,'p_revision_payload':revision},endpoint='rpc/studio_save_quote')
    else:
        version=store.put('quote:'+ident,'quote',owner,payload,expected)
        store.put(revision_id,'revision',owner,revision,0)
        auth.audit(user,'quote.saved',ident,{'version':version,'number':q['meta']['number']})
    return {'quote':q,'version':version,'updated':stamp}


def get_route(user,path,query):
    if path=='/api/dashboard':return features.dashboard(user)
    if path=='/api/tasks':return features.tasks(user)
    if path=='/api/profile-requests':return features.profile_requests(user)
    if path=='/api/quotes':return list_quotes(user,query.get('q',[''])[0])
    if path.startswith('/api/quotes/'):
        parts=path.split('/');row=quote_row(user,parts[3])
        if len(parts)>4 and parts[4]=='revisions':
            return sorted([r['payload'] for r in store.listing('revision') if r['payload']['quoteId']==parts[3]],key=lambda x:x['version'],reverse=True)
        threading.Thread(target=_audit_open,args=(user,parts[3],row['payload']['quote']['meta']['number'],row['payload']['quote']['customer']['name']),daemon=True).start()
        return {**row['payload'],'version':row['version']}
    if path=='/api/assistant-history':
        ident=query.get('quoteId',[''])[0];quote_row(user,ident)
        return sorted([r['payload'] for r in store.listing('event') if r['payload'].get('action')=='ai.request' and r['payload'].get('target')==ident and (user['role']=='admin' or r['owner']==user['id'])],key=lambda e:e['at'])[-20:]
    if path=='/api/users':auth.require_admin(user);return auth.users()
    if path=='/api/activity':
        auth.require_admin(user)
        quotes={r['payload']['quote']['id']:r['payload']['quote'] for r in store.listing('quote')}
        events=sorted([r['payload'] for r in store.listing('event') if r['payload'].get('at')],key=lambda r:r['at'],reverse=True)[:500]
        for e in events:
            q=quotes.get(e.get('target'))
            if q:e['quoteNumber']=q['meta']['number'];e['customer']=q['customer']['name']
        return events
    if path=='/api/messages':
        return features.chat_messages(user,query.get('channel',['team'])[0])
    raise LookupError()

def post_route(user,path,body):
    if path=='/api/tasks':return features.create_task(user,body)
    if path=='/api/tasks/update':return features.update_task(user,body)
    if path=='/api/profile-requests':return features.request_profile(user,body)
    if path=='/api/profile-requests/decide':return features.decide_profile(user,body)
    if path=='/api/messages/update':return features.edit_message(user,body)
    if path=='/api/quotes':return save_quote(user,body)
    if path=='/api/users':return auth.edit_user(user,body)
    if path=='/api/messages':
        channel=body.get('channel','team')
        if channel not in ['team','admin']:raise ValueError('Geçersiz kanal.')
        if channel=='admin':auth.require_admin(user)
        text=str(body.get('text','')).strip()[:4000]
        if not text:raise ValueError('Mesaj boş olamaz.')
        ident='message:'+uuid.uuid4().hex
        message={'id':ident,'channel':channel,'text':text,'at':auth.now(),'author':user['username'],'name':(' '.join([user.get('firstName',''),user.get('lastName','')]).strip() or user['username'])}
        store.put(ident,'message',user['id'],message,0)
        if channel=='admin':auth.audit(user,'chat.sent',ident,{'channel':channel})
        return message
    if path=='/api/activity':
        action=body.get('action')
        if action not in ['quote.imported','quote.exported','ai.applied','ai.undone','quote.revision_restored','quote.pdf_downloaded','quote.latex_downloaded']:raise ValueError('Geçersiz işlem.')
        ident=str(body.get('quoteId',''))[:64]
        detail={}
        if ident:
            row=quote_row(user,ident);detail={'number':row['payload']['quote']['meta']['number'],'customer':row['payload']['quote']['customer']['name']}
        auth.audit(user,action,ident,detail);return {'ok':True}
    raise LookupError()

def migrate_legacy(db):
    for ident,number,customer,updated,payload in db.execute('SELECT id,number,customer,updated,payload FROM quotes').fetchall():
        if not store.get('quote:'+ident):
            q=normalize_quote(json.loads(payload));q['id']=ident
            store.put('quote:'+ident,'quote',auth.ROOT_ADMIN,{'quote':q,'updated':updated,'updatedBy':'admin','ownerName':'admin'},0)
