import os,tempfile,unittest,copy
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import accounts as auth, workspace_store as store, collaboration_api as api
from domain import normalize_quote,calculate,latex_document
from studio_ai import propose

class TeamTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory();self.before=os.environ.get('STUDIO_DB');os.environ['STUDIO_DB']=self.temp.name+'/test.sqlite3'
  auth.bootstrap('test-password-123');self.admin=auth.public(store.get(auth.ROOT_ADMIN)['payload'])
  self.alice=auth.edit_user(self.admin,{'username':'alice','password':'alice-password'})
  self.bob=auth.edit_user(self.admin,{'username':'bobby','password':'bobby-password'})
 def tearDown(self):
  if self.before:os.environ['STUDIO_DB']=self.before
  else:os.environ.pop('STUDIO_DB',None)
  self.temp.cleanup()
 def test_owner_and_admin_visibility(self):
  result=api.save_quote(self.alice,{'quote':{'items':[],'customer':{'name':'Example'}},'version':0});ident=result['quote']['id']
  self.assertEqual(len(api.list_quotes(self.alice)),1);self.assertEqual(len(api.list_quotes(self.bob)),0);self.assertEqual(len(api.list_quotes(self.admin)),1)
  with self.assertRaises(PermissionError):api.quote_row(self.bob,ident)
  with self.assertRaises(PermissionError):api.save_quote(self.bob,{'quote':result['quote'],'version':1})
 def test_role_guard_and_root_admin(self):
  with self.assertRaises(PermissionError):auth.edit_user(self.alice,{'username':'evil','password':'password123','role':'admin'})
  with self.assertRaises(ValueError):auth.edit_user(self.admin,{'id':auth.ROOT_ADMIN,'role':'user'})
  user=auth.edit_user(self.admin,{'id':self.alice['id'],'role':'admin'});self.assertEqual(user['role'],'admin')
  user=auth.edit_user(self.admin,{'id':self.alice['id'],'role':'user'});self.assertEqual(user['role'],'user')
 def test_session_logout_and_disabled_user(self):
  token,_=auth.login('alice','alice-password');self.assertEqual(auth.session(token)['username'],'alice')
  auth.logout(token,self.alice);self.assertIsNone(auth.session(token))
  token,_=auth.login('alice','alice-password');auth.edit_user(self.admin,{'id':self.alice['id'],'active':False});self.assertIsNone(auth.session(token))
  self.assertNotIn('passwordHash',self.alice)
 def test_quote_conflict_and_revisions(self):
  first=api.save_quote(self.alice,{'quote':{'items':[]},'version':0});q=first['quote'];q['customer']['name']='Changed'
  second=api.save_quote(self.alice,{'quote':q,'version':1});self.assertEqual(second['version'],2)
  with self.assertRaises(ValueError):api.save_quote(self.alice,{'quote':q,'version':1})
  rev=api.get_route(self.alice,'/api/quotes/'+q['id']+'/revisions',{});self.assertEqual(len(rev),2);self.assertEqual(rev[1]['quote']['customer']['name'],'')
 def test_admin_channel_denied(self):
  with self.assertRaises(PermissionError):api.post_route(self.alice,'/api/messages',{'channel':'admin','text':'hidden'})
  with self.assertRaises(PermissionError):api.get_route(self.alice,'/api/messages',{'channel':['admin']})
  api.post_route(self.admin,'/api/messages',{'channel':'admin','text':'notice'});self.assertEqual(len(api.get_route(self.alice,'/api/messages',{'channel':['team']})),0)
 def test_stor_json_roundtrip_preserves_units_and_price_mode(self):
  raw={'schema':'legacy','version':2,'quote':{'quoteNo':'TEST-TR','customer':'Example','rows':[{'width':'100','height':'200','qty':2,'price':'46','priceMode':'m2','room':'Oda','note':'Keep source'}]}}
  q=normalize_quote(raw);self.assertEqual(q['meta']['currency'],'TRY');self.assertEqual(calculate(q)['total'],18400)
  self.assertEqual(q,normalize_quote({'schema':'blindmax.quote-studio','version':3,'quote':q}));self.assertEqual(q['extensions']['importedStorQuote']['rows'][0]['note'],'Keep source')
  self.assertIn('FİYAT TEKLİFİ',latex_document(q))
 def test_ai_proposal_has_no_side_effect_and_blocks_identity(self):
  q=normalize_quote({'items':[]});before=copy.deepcopy(q);result=propose(q,[{'path':'terms.notes','value':'New note'}]);self.assertEqual(q,before);self.assertEqual(result['terms']['notes'],'New note')
  with self.assertRaises(ValueError):propose(q,[{'path':'id','value':'someone-else'}])
  with self.assertRaises(ValueError):propose(q,[{'path':'__proto__.admin','value':True}])
 def test_public_assets_do_not_query_sessions(self):
  import server
  handler=server.Handler.__new__(server.Handler);handler.path='/style.css';handler.headers={'Host':'127.0.0.1:8765'}
  def forbidden():raise AssertionError('Public assets must not query Supabase sessions')
  handler.user=forbidden;responses=[];handler.send=lambda body,status=200,**kwargs:responses.append(status)
  handler.do_GET();self.assertEqual(responses,[200])
  handler.path='/renders/'+'a'*32+'/main.pdf';handler.user=lambda:None;handler.do_GET();self.assertEqual(responses[-1],401)
 def test_password_reset_revokes_old_session(self):
  token,_=auth.login('alice','alice-password');auth.edit_user(self.admin,{'id':self.alice['id'],'password':'new-password-123'});self.assertIsNone(auth.session(token))
 def test_future_backup_rejected(self):
  with self.assertRaises(ValueError):normalize_quote({'schema':'blindmax.quote-studio','version':99,'quote':{'items':[]}})
