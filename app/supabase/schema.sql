-- Server-only application data. Browser clients receive no Supabase secret.
create table if not exists public.studio_documents (
 id text primary key,
 kind text not null check (kind in ('user','session','quote','revision','message','event','render')),
 owner text not null,
 payload jsonb not null,
 version integer not null default 1 check (version > 0)
);
create index if not exists studio_documents_kind_owner on public.studio_documents(kind,owner);
alter table public.studio_documents enable row level security;
revoke all on public.studio_documents from anon, authenticated;
grant select,insert,update,delete on public.studio_documents to service_role;
-- Intentionally no anonymous/authenticated RLS policies. Authorization is checked
-- by the Python server using its HttpOnly session before every repository action.
