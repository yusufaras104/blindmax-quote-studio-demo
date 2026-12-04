"""Dashboard, expiring chat, assignments and approved account changes."""
from datetime import datetime, timezone, timedelta
import uuid
import re
import accounts as auth
import workspace_store as store
from domain import calculate

CHAT_LIFETIME = timedelta(days=3)

def _now():
    return datetime.now(timezone.utc)

def _parse(value):
    try:return datetime.fromisoformat(value.replace('Z','+00:00'))
    except (AttributeError,ValueError):return datetime.min.replace(tzinfo=timezone.utc)

def _records(action):
    return [row for row in store.listing('event') if row['payload'].get('action')==action]

def _user(user_id):
    row=store.get(user_id)
    if not row or row['kind']!='user':raise ValueError('Kullanıcı bulunamadı.')
    return row

def _task_public(row):
    return {**row['payload']['task'],'version':row['version']}

def tasks(user):
    result=[]
    for row in _records('task.record'):
        task=row['payload']['task']
        if user['role']=='admin' or user['id'] in (task['assigneeId'],task['creatorId']):result.append(_task_public(row))
    return sorted(result,key=lambda task:task['createdAt'],reverse=True)

def create_task(user,body):
    auth.require_admin(user)
    assignee=str(body.get('assigneeId',''))
    account=_user(assignee)['payload']
    if not account.get('active'):raise ValueError('Pasif kullanıcıya görev atanamaz.')
    title=str(body.get('title','')).strip()[:160]
    note=str(body.get('note','')).strip()[:3000]
    if not title:raise ValueError('Görev başlığı gerekli.')
    ident='task:'+uuid.uuid4().hex
    task={'id':ident,'title':title,'note':note,'creatorId':user['id'],'creatorName':user['username'],
          'assigneeId':assignee,'assigneeName':account['username'],'status':'assigned','createdAt':auth.now(),
          'acceptedAt':None,'assigneeDoneAt':None,'creatorDoneAt':None,'archivedAt':None}
    store.put(ident,'event',assignee,{'action':'task.record','task':task},0)
    auth.audit(user,'task.assigned',ident,{'title':title,'assignee':account['username']})
    return task

def update_task(user,body):
    ident=str(body.get('id',''))
    row=store.get(ident)
    if not row or row['kind']!='event' or row['payload'].get('action')!='task.record':raise LookupError()
    task=dict(row['payload']['task']);action=body.get('action')
    if action=='accept' and user['id']==task['assigneeId'] and task['status']=='assigned':
        task['status']='active';task['acceptedAt']=auth.now()
    elif action=='done' and task['status'] in ('active','waiting') and user['id'] in (task['assigneeId'],task['creatorId']):
        field='assigneeDoneAt' if user['id']==task['assigneeId'] and not task['assigneeDoneAt'] else 'creatorDoneAt'
        if field=='creatorDoneAt' and user['id']!=task['creatorId']:raise PermissionError('Yönetici onayı gerekli.')
        task[field]=auth.now()
        task['status']='archived' if task['assigneeDoneAt'] and task['creatorDoneAt'] else 'waiting'
        if task['status']=='archived':task['archivedAt']=auth.now()
    else:raise PermissionError('Bu görev işlemi şu anda yapılamaz.')
    store.put(ident,'event',row['owner'],{'action':'task.record','task':task},row['version'])
    auth.audit(user,'task.'+action,ident,{'title':task['title'],'status':task['status']})
    return task

def profile_requests(user):
    rows=_records('profile.request')
    rows=[r for r in rows if user['role']=='admin' or r['owner']==user['id']]
    return sorted([{'id':r['id'],'userId':r['owner'],'username':r['payload']['username'],
                    'changes':r['payload']['changes'],'status':r['payload']['status'],
                    'createdAt':r['payload']['createdAt'],'decidedAt':r['payload'].get('decidedAt'),
                    'decidedBy':r['payload'].get('decidedBy')} for r in rows],key=lambda r:r['createdAt'],reverse=True)

def request_profile(user,body):
    changes={}
    for key in ('firstName','lastName','phone','email'):
        if key in body and str(body[key])!=str(user.get(key,'')):changes[key]=str(body[key]).strip()[:300]
    username=str(body.get('username',user['username'])).strip().lower()
    if username!=user['username']:
        if user['id']==auth.ROOT_ADMIN:raise ValueError('Ana admin kullanıcı adı değiştirilemez.')
        if not re.fullmatch(r'[a-z0-9_.-]{3,40}',username):raise ValueError('Kullanıcı adı 3–40 karakter olmalı.')
        if any(u['username']==username and u['id']!=user['id'] for u in auth.users()):raise ValueError('Kullanıcı adı zaten kullanılıyor.')
        changes['username']=username
    secret=body.get('password') or ''
    if secret:changes['password']='Yeni şifre talep edildi'
    if not changes:raise ValueError('Değişiklik yapılmadı.')
    ident='profile:'+uuid.uuid4().hex
    payload={'action':'profile.request','username':user['username'],'changes':changes,
             'passwordHash':auth.password_hash(secret) if secret else None,'status':'pending','createdAt':auth.now()}
    store.put(ident,'event',user['id'],payload,0)
    auth.audit(user,'profile.requested',ident,{'fields':list(changes)})
    return {'id':ident,'status':'pending'}

def decide_profile(user,body):
    auth.require_admin(user)
    ident=str(body.get('id',''))
    row=store.get(ident)
    if not row or row['kind']!='event' or row['payload'].get('action')!='profile.request':raise LookupError()
    payload=dict(row['payload'])
    if payload['status']!='pending':raise ValueError('Talep zaten sonuçlandırılmış.')
    decision=body.get('decision')
    if decision not in ('approve','reject'):raise ValueError('Karar geçersiz.')
    if decision=='approve':
        account=_user(row['owner']);updated=dict(account['payload'])
        for key,value in payload['changes'].items():
            if key!='password':updated[key]=value
        if 'username' in payload['changes'] and any(u['username']==updated['username'] and u['id']!=updated['id'] for u in auth.users()):raise ValueError('Kullanıcı adı başka biri tarafından alınmış.')
        if payload.get('passwordHash'):
            updated['passwordHash']=payload['passwordHash'];updated['authVersion']=updated.get('authVersion',0)+1
        store.put(updated['id'],'user',updated['id'],updated,account['version'])
    payload['status']='approved' if decision=='approve' else 'rejected'
    payload['passwordHash']=None
    payload['decidedAt']=auth.now();payload['decidedBy']=user['username']
    store.put(ident,'event',row['owner'],payload,row['version'])
    auth.audit(user,'profile.'+payload['status'],ident,{'username':payload['username'],'fields':list(payload['changes'])})
    return {'id':ident,'status':payload['status']}

def chat_messages(user,channel):
    if channel not in ('team','admin'):raise ValueError('Geçersiz kanal.')
    if channel=='admin':auth.require_admin(user)
    cutoff=_now()-CHAT_LIFETIME;result=[]
    for row in store.listing('message'):
        msg=row['payload']
        if msg.get('channel')=='team' and _parse(msg.get('at'))<cutoff:
            store.delete(row['id'],row['version'])
            continue
        if msg.get('channel')==channel and not msg.get('deleted'):
            result.append({**msg,'mine':row['owner']==user['id']})
    return sorted(result,key=lambda m:m['at'])[-200:]

def purge_team_messages():
    cutoff=_now()-CHAT_LIFETIME
    for row in store.listing('message'):
        msg=row['payload']
        if msg.get('channel')=='team' and _parse(msg.get('at'))<cutoff:
            store.delete(row['id'],row['version'])
    for row in store.listing('event'):
        event=row['payload']
        if event.get('action')=='chat.sent' and event.get('details',{}).get('channel')=='team' and _parse(event.get('at'))<cutoff:
            store.delete(row['id'],row['version'])

def edit_message(user,body):
    ident=str(body.get('id',''));row=store.get(ident)
    if not row or row['kind']!='message':raise LookupError()
    if row['owner']!=user['id']:raise PermissionError('Yalnızca kendi mesajını değiştirebilirsin.')
    msg=dict(row['payload'])
    if msg.get('deleted') or (msg['channel']=='team' and _parse(msg['at'])<_now()-CHAT_LIFETIME):raise LookupError()
    action=body.get('action')
    if action=='edit':
        value=str(body.get('text','')).strip()[:4000]
        if not value:raise ValueError('Mesaj boş olamaz.')
        msg['text']=value;msg['editedAt']=auth.now()
    elif action=='delete':msg['deleted']=True;msg['text']='';msg['deletedAt']=auth.now()
    else:raise ValueError('Geçersiz mesaj işlemi.')
    store.put(ident,'message',row['owner'],msg,row['version'])
    return msg

def dashboard(user):
    quotes=[];totals={};months={};owners={}
    for row in store.listing('quote'):
        if user['role']!='admin' and row['owner']!=user['id']:continue
        q=row['payload']['quote'];summary=calculate(q);currency=q['meta']['currency']
        if summary['complete']:totals[currency]=totals.get(currency,0)+summary['total']
        month=row['payload']['updated'][:7];months[month]=months.get(month,0)+1
        owners[row['owner']]=owners.get(row['owner'],0)+1
        quotes.append({'id':q['id'],'number':q['meta']['number'],'customer':q['customer']['name'],
                       'date':q['meta']['date'],'updated':row['payload']['updated'],'ownerName':row['payload'].get('ownerName',''),
                       'currency':currency,'total':summary['total'] if summary['complete'] else None,'version':row['version']})
    visible_tasks=tasks(user)
    events=[r['payload'] for r in store.listing('event') if r['payload'].get('at') and (user['role']=='admin' or r['owner']==user['id'])]
    events=sorted(events,key=lambda e:e['at'],reverse=True)[:80]
    quote_map={q['id']:q for q in quotes}
    for event in events:
        target=quote_map.get(event.get('target'))
        if target:event['quoteNumber']=target['number'];event['customer']=target['customer']
    team=[]
    if user['role']=='admin':
        for account in auth.users():
            team.append({'id':account['id'],'name':(' '.join([account.get('firstName',''),account.get('lastName','')]).strip() or account['username']),
                         'username':account['username'],'role':account['role'],'quotes':owners.get(account['id'],0),
                         'activeTasks':sum(1 for task in visible_tasks if task['assigneeId']==account['id'] and task['status']!='archived')})
    return {'quotes':sorted(quotes,key=lambda q:q['updated'],reverse=True),'totals':totals,'months':dict(sorted(months.items())),
            'owners':owners,'tasks':visible_tasks,'events':events,'userCount':len(auth.users()) if user['role']=='admin' else None,
            'team':team,'pendingRequests':sum(1 for r in _records('profile.request') if r['payload']['status']=='pending') if user['role']=='admin' else None}
