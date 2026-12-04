import os,tempfile,unittest,sys
from pathlib import Path
from datetime import datetime,timezone,timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import accounts as auth, workspace_store as store, collaboration_api as api, feature_api as features

class FeatureTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.before=os.environ.get('STUDIO_DB');os.environ['STUDIO_DB']=self.temp.name+'/test.sqlite3'
  auth.bootstrap('test-password-123');self.admin=auth.public(store.get(auth.ROOT_ADMIN)['payload'])
  self.worker=auth.edit_user(self.admin,{'username':'worker','password':'worker-password'})
  self.other=auth.edit_user(self.admin,{'username':'other','password':'other-password'})
 def tearDown(self):
  if self.before:os.environ['STUDIO_DB']=self.before
  else:os.environ.pop('STUDIO_DB',None)
  self.temp.cleanup()
 def test_task_requires_assignee_and_both_confirmations(self):
  with self.assertRaises(PermissionError):features.create_task(self.worker,{'title':'No','assigneeId':self.other['id']})
  task=features.create_task(self.admin,{'title':'Ölçüleri kontrol et','note':'Bahçe kapısı','assigneeId':self.worker['id']})
  self.assertEqual(len(features.tasks(self.worker)),1)
  self.assertEqual(len(features.tasks(self.other)),0)
  with self.assertRaises(PermissionError):features.update_task(self.other,{'id':task['id'],'action':'accept'})
  task=features.update_task(self.worker,{'id':task['id'],'action':'accept'});self.assertEqual(task['status'],'active')
  task=features.update_task(self.worker,{'id':task['id'],'action':'done'});self.assertEqual(task['status'],'waiting')
  task=features.update_task(self.admin,{'id':task['id'],'action':'done'});self.assertEqual(task['status'],'archived')
  self.assertIsNotNone(task['archivedAt'])
 def test_profile_request_approval_and_hash(self):
  token,_=auth.login('worker','worker-password')
  req=features.request_profile(self.worker,{'username':'worker-new','password':'new-password-123','firstName':'Ali'})
  self.assertEqual(auth.session(token)['username'],'worker')
  self.assertNotIn('new-password-123',str(features.profile_requests(self.admin)))
  with self.assertRaises(PermissionError):features.decide_profile(self.other,{'id':req['id'],'decision':'approve'})
  features.decide_profile(self.admin,{'id':req['id'],'decision':'approve'})
  self.assertIsNone(auth.session(token))
  self.assertEqual(auth.login('worker-new','new-password-123')[1]['firstName'],'Ali')
  self.assertIsNone(store.get(req['id'])['payload']['passwordHash'])
 def test_chat_expires_and_edits_are_owned(self):
  msg=api.post_route(self.worker,'/api/messages',{'channel':'team','text':'First'})
  with self.assertRaises(PermissionError):features.edit_message(self.other,{'id':msg['id'],'action':'delete'})
  changed=features.edit_message(self.worker,{'id':msg['id'],'action':'edit','text':'Updated'})
  self.assertEqual(changed['text'],'Updated')
  self.assertEqual(features.chat_messages(self.worker,'team')[0]['text'],'Updated')
  row=store.get(msg['id']);old=(datetime.now(timezone.utc)-timedelta(days=4)).isoformat()
  store.put(msg['id'],'message',row['owner'],{**row['payload'],'at':old},row['version'])
  features.purge_team_messages();self.assertIsNone(store.get(msg['id']))
  notice=api.post_route(self.admin,'/api/messages',{'channel':'admin','text':'Keep'})
  row=store.get(notice['id']);store.put(notice['id'],'message',row['owner'],{**row['payload'],'at':old},row['version'])
  features.purge_team_messages();self.assertIsNotNone(store.get(notice['id']))
 def test_archive_date_and_dashboard_owner_scope(self):
  api.save_quote(self.worker,{'quote':{'meta':{'number':'T-01','date':'2026-12-02'},'customer':{'name':'Test Customer'},'items':[]},'version':0})
  self.assertEqual(len(api.list_quotes(self.worker,'2026-12-02')),1)
  self.assertEqual(len(api.list_quotes(self.other,'2026-12-02')),0)
  self.assertEqual(features.dashboard(self.worker)['quotes'][0]['number'],'T-01')
  self.assertEqual(len(features.dashboard(self.other)['quotes']),0)
 def test_custom_latex_rejects_file_access(self):
  from domain import normalize_quote
  from server import render_quote
  q=normalize_quote({'items':[],'extensions':{'customLatex':r'\documentclass{article}\input{/etc/passwd}\begin{document}X\end{document}'}})
  with self.assertRaisesRegex(ValueError,'dış dosya'):render_quote(q)
