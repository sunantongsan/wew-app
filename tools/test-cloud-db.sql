\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.identities(user_id uuid not null references auth.users(id),provider text not null);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant usage on schema auth to authenticated,anon;
insert into auth.users values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),('cccccccc-cccc-cccc-cccc-cccccccccccc');
insert into auth.identities values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','google'),('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','google');
\ir ../server/duck_village_cloud_backup.sql
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',false);
do $$
declare a jsonb; second_try jsonb; town jsonb:='{"gems":50,"b":[{"t":"hall"}],"coins":80}';
begin
 a:=public.dv_cloud_backup('link',town,null);
 if a->'snapshot'->>'gems'<>'150' or a->>'reward'<>'true' or a->>'revision'<>'1' then raise exception 'first reward'; end if;
 second_try:=public.dv_cloud_backup('link',town,null);
 if second_try->'snapshot'->>'gems'<>'150' or second_try->>'reward'<>'false' then raise exception 'duplicate reward'; end if;
 a:=public.dv_cloud_backup('backup',town|| '{"cloudLink":{"uid":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',1);
 if a->>'revision'<>'2' then raise exception 'backup';end if;
 a:=public.dv_cloud_backup('backup',town|| '{"cloudLink":{"uid":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',1);
 if a->>'conflict'<>'true' then raise exception 'stale revision';end if;
 begin
 perform public.dv_cloud_backup('backup',town|| '{"cloudLink":{"uid":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}}',2);
 raise exception 'mismatch not denied';
 exception when insufficient_privilege then null;end;
 a:=public.dv_cloud_backup('delete','{"cloudLink":{"uid":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}}',2);
 if a->'snapshot'<>'null'::jsonb then raise exception 'delete';end if;
 a:=public.dv_cloud_backup('link',town,null);
 if a->>'reward'<>'false' or a->'snapshot'->>'gems'<>'50' then raise exception 'deleted reward issued twice';end if;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',false);
do $$declare a jsonb;begin
 a:=public.dv_cloud_backup('read',null,null);
 if a->'snapshot'<>'null'::jsonb then raise exception 'other account data leaked';end if;
end$$;
select set_config('request.jwt.claim.sub','cccccccc-cccc-cccc-cccc-cccccccccccc',false);
do $$begin
 begin
 perform public.dv_cloud_backup('read',null,null);
 raise exception 'non-google account not denied';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
set role anon;
do $$begin
 begin
 perform public.dv_cloud_backup('read',null,null);
 raise exception 'guest not denied';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
