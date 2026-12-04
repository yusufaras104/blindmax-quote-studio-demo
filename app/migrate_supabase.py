"""Idempotent local-to-Supabase copy. Never deletes local records or remote rows."""
import json,sqlite3
from pathlib import Path
import workspace_store as store

def main():
 if not store.remote():raise SystemExit('Supabase sunucu ayarları eksik.')
 with sqlite3.connect(Path(__file__).parent/'data/workspace.sqlite3') as conn:
  rows=conn.execute("SELECT id,kind,owner,payload,version FROM documents WHERE kind NOT IN ('session','render')").fetchall()
 copied=existing=0
 for ident,kind,owner,payload,version in rows:
  remote=store.get(ident)
  if remote:
   existing+=1;continue
  store.request('POST','',{'id':ident,'kind':kind,'owner':owner,'payload':json.loads(payload),'version':version});copied+=1
 print(json.dumps({'copied':copied,'existingUntouched':existing,'localDatabasePreserved':True}))
if __name__=='__main__':main()
