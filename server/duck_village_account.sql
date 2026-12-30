-- Additive isolated account backup migration. Stage and verify before production.
begin;
create schema if not exists dv_account_private;
revoke all on schema dv_account_private from public;
grant usage on schema dv_account_private to authenticated;
create table if not exists dv_account_private.backups (
 user_id uuid primary key references auth.users(id) on delete cascade,
 town_id uuid unique not null, revision bigint not null default 1,
 snapshot jsonb not null, updated_at timestamptz not null default now()
);
alter table dv_account_private.backups enable row level security;
revoke all on dv_account_private.backups from public, anon, authenticated;
create or replace function dv_account_private.act(p_action text,p_town uuid,p_save jsonb,p_revision bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid(); r dv_account_private.backups; saved jsonb;
begin
 if uid is null or not (coalesce(auth.jwt()->'app_metadata'->>'provider','')='google' or coalesce(auth.jwt()->'app_metadata'->'providers','[]'::jsonb) ? 'google') then
  raise exception 'Google account required' using errcode='42501';
 end if;
 if p_action='get' then
  select * into r from dv_account_private.backups where user_id=uid;
  if not found then return null; end if;
 elsif p_action in ('link','save') then
  if p_town is null or p_save is null or jsonb_typeof(p_save) <> 'object' or octet_length(p_save::text)>1048576
   or coalesce(p_save->>'v','')<>'4' or jsonb_typeof(p_save->'gems') is distinct from 'number'
   or jsonb_typeof(p_save->'coins') is distinct from 'number' or jsonb_typeof(p_save->'b') is distinct from 'array'
   or jsonb_typeof(p_save->'receipts') is distinct from 'array'
   or not exists(select 1 from jsonb_array_elements(p_save->'b') b where b->>'t'='hall')
   or coalesce(p_save->'dvAccount'->>'town','')<>p_town::text then
    raise exception 'Invalid snapshot' using errcode='22023';
  end if;
  if p_action='link' then
   if p_save->'dvAccount'->>'owner' is not null then raise exception 'Village already linked'; end if;
   saved:=jsonb_set(p_save,'{gems}',to_jsonb((p_save->>'gems')::numeric+100));
   saved:=jsonb_set(saved,'{dvAccount}',jsonb_build_object('town',p_town,'owner',uid,'reward',true));
   insert into dv_account_private.backups(user_id,town_id,snapshot) values(uid,p_town,saved) on conflict(user_id) do nothing;
   select * into r from dv_account_private.backups where user_id=uid;
  else
   if (p_save->'dvAccount'->>'owner') is distinct from uid::text or p_save->'dvAccount'->>'reward' is distinct from 'true' then
     raise exception 'Invalid ownership' using errcode='42501';
   end if;
   update dv_account_private.backups set snapshot=p_save,revision=revision+1,updated_at=now()
   where user_id=uid and town_id=p_town and revision=p_revision returning * into r;
   if not found then return jsonb_build_object('conflict',true); end if;
  end if;
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('town_id',r.town_id,'revision',r.revision,'snapshot',r.snapshot,'updated_at',r.updated_at);
end $$;
revoke all on function dv_account_private.act(text,uuid,jsonb,bigint) from public,anon;
grant execute on function dv_account_private.act(text,uuid,jsonb,bigint) to authenticated;
create or replace function public.dv_account_action(p_action text,p_town uuid default null,p_save jsonb default null,p_revision bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
select dv_account_private.act(p_action,p_town,p_save,p_revision)
$$;
revoke all on function public.dv_account_action(text,uuid,jsonb,bigint) from public,anon;
grant execute on function public.dv_account_action(text,uuid,jsonb,bigint) to authenticated;
commit;
