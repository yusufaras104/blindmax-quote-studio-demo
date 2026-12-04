create or replace function public.studio_save_quote(p_id text,p_owner text,p_payload jsonb,p_expected integer,p_revision_id text,p_revision_payload jsonb)
returns integer language plpgsql set search_path=public as $$
declare next_version integer;
begin
 if p_expected = 0 then
  insert into studio_documents(id,kind,owner,payload,version) values(p_id,'quote',p_owner,p_payload,1) on conflict do nothing returning version into next_version;
 else
  update studio_documents set payload=p_payload,version=version+1 where id=p_id and kind='quote' and owner=p_owner and version=p_expected returning version into next_version;
 end if;
 if next_version is null then raise exception 'Quote changed in another session'; end if;
 insert into studio_documents(id,kind,owner,payload,version) values(p_revision_id,'revision',p_owner,p_revision_payload,1);
 insert into studio_documents(id,kind,owner,payload,version) values('event:'||gen_random_uuid()::text,'event',p_owner,jsonb_build_object('at',p_payload->>'updated','actor',p_payload->>'updatedBy','action','quote.saved','target',p_payload->'quote'->>'id','details',jsonb_build_object('version',next_version,'number',p_payload->'quote'->'meta'->>'number')),1);
 return next_version;
end; $$;
revoke all on function public.studio_save_quote(text,text,jsonb,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.studio_save_quote(text,text,jsonb,integer,text,jsonb) to service_role;
