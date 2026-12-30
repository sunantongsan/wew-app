-- Duck Village only. Do not apply until reviewed/tested against an isolated DB.
begin;
create schema if not exists dv_cloud_private;
revoke all on schema dv_cloud_private from public, anon, authenticated;
create table dv_cloud_private.saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  snapshot jsonb,
  revision bigint not null default 1 check (revision > 0),
  reward_claimed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table dv_cloud_private.saves enable row level security;
revoke all on dv_cloud_private.saves from public, anon, authenticated;
create function dv_cloud_private.google_uid() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (
    select 1 from auth.identities i where i.user_id=u and i.provider='google'
  ) or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception 'Google account required' using errcode='42501';
  end if;
  return u;
end $$;
revoke all on function dv_cloud_private.google_uid() from public,anon,authenticated;
create function dv_cloud_private.validate_town(p jsonb) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p)='object' and octet_length(p::text)<=524288
   and jsonb_typeof(p->'gems')='number'
   and (p->>'gems')::numeric between 0 and 1000000000000
   and trunc((p->>'gems')::numeric)=(p->>'gems')::numeric
   and jsonb_typeof(p->'b')='array' and jsonb_array_length(p->'b') between 1 and 10000
   and p->'b'->0->>'t'='hall',false)
$$;
revoke all on function dv_cloud_private.validate_town(jsonb) from public,anon,authenticated;
create function dv_cloud_private.call(p_action text,p_snapshot jsonb,p_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=dv_cloud_private.google_uid(); r dv_cloud_private.saves%rowtype;
        new_town jsonb; first_reward boolean:=false;
begin
  -- Serialize writes and first-link gift for the same account, even across phones.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text, 7629));
  select * into r from dv_cloud_private.saves where user_id=u;
  if p_action='read' then
    return jsonb_build_object('owner',u,'revision',coalesce(r.revision,0),'snapshot',r.snapshot,'reward',false);
  elsif p_action='link' then
    if r.snapshot is not null then
      return jsonb_build_object('owner',u,'revision',r.revision,'snapshot',r.snapshot,'reward',false);
    end if;
    if not dv_cloud_private.validate_town(p_snapshot) then raise exception 'Invalid town'; end if;
    if p_snapshot->'cloudLink'->>'uid' is not null and p_snapshot->'cloudLink'->>'uid'<>u::text then raise exception 'Account mismatch' using errcode='42501'; end if;
    first_reward:=not coalesce(r.reward_claimed,false);
    new_town:=jsonb_set(p_snapshot - 'cloudLink', '{gems}',to_jsonb((p_snapshot->>'gems')::bigint+case when first_reward then 100 else 0 end));
    new_town:=jsonb_set(new_town,'{accountLinkReward}','true'::jsonb);
    insert into dv_cloud_private.saves(user_id,snapshot,revision,reward_claimed)
      values(u,new_town,1,true)
      on conflict(user_id) do update set snapshot=excluded.snapshot,revision=saves.revision+1,reward_claimed=true,updated_at=now()
      returning * into r;
  elsif p_action='backup' then
    if p_snapshot->'cloudLink'->>'uid' is distinct from u::text then raise exception 'Account mismatch' using errcode='42501'; end if;
    if not dv_cloud_private.validate_town(p_snapshot) then raise exception 'Invalid town'; end if;
    if r.snapshot is null or r.revision is distinct from p_revision then
      return jsonb_build_object('conflict',true,'owner',u,'revision',coalesce(r.revision,0),'snapshot',r.snapshot,'reward',false);
    end if;
    new_town:=jsonb_set(p_snapshot - 'cloudLink','{accountLinkReward}','true'::jsonb);
    update dv_cloud_private.saves set snapshot=new_town,revision=revision+1,updated_at=now() where user_id=u returning * into r;
  elsif p_action='delete' then
    if p_snapshot->'cloudLink'->>'uid' is distinct from u::text then raise exception 'Account mismatch' using errcode='42501'; end if;
    update dv_cloud_private.saves set snapshot=null,revision=revision+1,updated_at=now() where user_id=u and revision=p_revision returning * into r;
    if not found then return jsonb_build_object('conflict',true); end if;
  else raise exception 'Unknown action';
  end if;
  return jsonb_build_object('owner',u,'revision',r.revision,'snapshot',r.snapshot,'reward',first_reward);
end $$;
revoke all on function dv_cloud_private.call(text,jsonb,bigint) from public,anon,authenticated;
grant usage on schema dv_cloud_private to authenticated;
grant execute on function dv_cloud_private.call(text,jsonb,bigint) to authenticated;
create function public.dv_cloud_backup(p_action text,p_snapshot jsonb default null,p_revision bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select dv_cloud_private.call(p_action,p_snapshot,p_revision)
$$;
revoke all on function public.dv_cloud_backup(text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.dv_cloud_backup(text,jsonb,bigint) to authenticated;
commit;
