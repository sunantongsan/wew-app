-- Duck Village neighbours: visiting, stealing and stealing back.
-- Clients can only call dv_call(); the tables are closed to them.
create table public.dv_towns(
  id uuid primary key default gen_random_uuid(), key_hash text, code text not null unique,
  na smallint not null default 0, nb smallint not null default 0, npc boolean not null default false,
  pop int not null default 0, tier smallint not null default 0, guard smallint not null default 0,
  coins bigint not null default 0, stock jsonb not null default '{}', snap jsonb not null default '{}',
  made_at timestamptz not null default now(), seen_at timestamptz not null default now());
create index dv_towns_seen on public.dv_towns(seen_at desc);
create table public.dv_friends(
  a uuid not null references public.dv_towns on delete cascade, b uuid not null references public.dv_towns on delete cascade,
  at timestamptz not null default now(), primary key(a,b));
create index dv_friends_b on public.dv_friends(b);
create table public.dv_raids(
  id bigint generated always as identity primary key,
  thief uuid not null references public.dv_towns on delete cascade, victim uuid not null references public.dv_towns on delete cascade,
  back_of bigint references public.dv_raids on delete set null,
  state text not null default 'on' check(state in('on','home','caught','left')),
  n smallint not null default 0, spots jsonb not null default '[]', bag jsonb not null default '{}',
  risk real not null default 0, fine int not null default 0, avenged boolean not null default false, told boolean not null default false,
  at timestamptz not null default now(), done_at timestamptz);
create index dv_raids_thief on public.dv_raids(thief,at desc);
create index dv_raids_victim on public.dv_raids(victim,done_at desc);
create index dv_raids_back on public.dv_raids(back_of);
alter table public.dv_towns enable row level security;
alter table public.dv_friends enable row level security;
alter table public.dv_raids enable row level security;
revoke all on public.dv_towns,public.dv_friends,public.dv_raids from public,anon,authenticated;

create function public.dv_num(j jsonb,lo numeric,hi numeric) returns numeric language sql immutable set search_path='' as
$$ select case when jsonb_typeof(j)='number' then least(hi,greatest(lo,floor((j#>>'{}')::numeric))) else lo end $$;

create function public.dv_public(t public.dv_towns) returns jsonb language sql stable set search_path='' as
$$ select jsonb_build_object('id',t.id,'na',t.na,'nb',t.nb,'npc',t.npc,'pop',t.pop,'tier',t.tier,'guard',t.guard) $$;

create function public.dv_raid_view(r public.dv_raids) returns jsonb language sql stable set search_path='' as
$$ select jsonb_build_object('id',r.id,'state',r.state,'n',r.n,'spots',r.spots,'bag',r.bag,'risk',r.risk,'fine',r.fine) $$;

-- why a town cannot be robbed right now; null means it can
create function public.dv_block(me uuid,t public.dv_towns) returns text language sql stable set search_path='' as
$$ select case
  when t.id=me then 'self'
  when exists(select 1 from public.dv_raids r where r.thief=me and r.victim=t.id and r.back_of is null and r.at>now()-interval '4 hours') then 'soon'
  when not t.npc and (select count(*) from public.dv_raids r where r.victim=t.id and r.state='home' and r.bag<>'{}' and r.done_at>now()-interval '8 hours')>=3 then 'shield'
  when t.pop<14 then 'small' end $$;

create function public.dv_call(p_id uuid,p_secret text,p_do text,p_a jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me public.dv_towns; t public.dv_towns; r public.dv_raids; o public.dv_raids; j jsonb; s jsonb; v_code text; k text; v int; q numeric; h text; bk boolean;
begin
  if length(coalesce(p_secret,'')) not between 24 and 100 or octet_length(p_a::text)>16000 then raise exception 'bad request'; end if;
  h:=encode(sha256(convert_to(p_secret,'UTF8')),'hex');
  if p_do='join' then
    select * into me from public.dv_towns where key_hash=h;
    if me.id is null then
      if (select count(*) from public.dv_towns where made_at>now()-interval '1 minute')>200 then raise exception 'busy'; end if;
      loop
        select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',1+floor(random()*31)::int,1),'') into v_code from generate_series(1,6);
        insert into public.dv_towns(key_hash,code,na,nb) values(h,v_code,floor(random()*24),floor(random()*24)) on conflict do nothing returning * into me;
        exit when me.id is not null;
      end loop;
    end if;
    return public.dv_public(me)||jsonb_build_object('code',me.code);
  end if;
  select * into me from public.dv_towns where id=p_id and key_hash=h for update;
  if me.id is null then raise exception 'bad player'; end if;

  if p_do='quit' then delete from public.dv_towns where id=me.id; return '{"ok":true}'; end if;

  if p_do='name' then
    update public.dv_towns set na=floor(random()*24),nb=floor(random()*24) where id=me.id returning * into me;
    return public.dv_public(me)||jsonb_build_object('code',me.code);
  end if;

  if p_do='sync' then
    if jsonb_typeof(p_a->'ack')='array' then
      update public.dv_raids set told=true where victim=me.id and not told and id in(select x::bigint from jsonb_array_elements_text(p_a->'ack') x where x~'^\d{1,15}$');
    end if;
    if jsonb_typeof(p_a->'b')='array' then
      select coalesce(jsonb_agg(jsonb_build_array(e->>0,public.dv_num(e->1,0,2),public.dv_num(e->2,-9,9),public.dv_num(e->3,-9,9),public.dv_num(e->4,1,20),case when e->>5~'^[a-z]{2,9}$' then e->>5 end)),'[]') into s
        from (select e from jsonb_array_elements(p_a->'b') with ordinality x(e,i) where i<=90 and jsonb_typeof(e)='array' and e->>0~'^[a-z]{2,9}$') z;
      select coalesce(jsonb_object_agg(g,public.dv_num(p_a->'stock'->g,0,60)),'{}') into j from unnest(array['corn','popcorn','berry','jam','pillow','snack']) g;
      update public.dv_towns set snap=jsonb_build_object('b',s,'isles',(select coalesce(jsonb_agg(i),'[]') from generate_series(1,2) i where p_a->'isles' @> to_jsonb(i))),
        stock=j,coins=public.dv_num(p_a->'coins',0,1e12),pop=public.dv_num(p_a->'pop',0,2000),tier=public.dv_num(p_a->'tier',0,3),guard=public.dv_num(p_a->'guard',0,24),seen_at=now() where id=me.id;
    end if;
    return jsonb_build_object('left',10-(select count(*) from public.dv_raids where thief=me.id and at>now()-interval '24 hours'),
     'log',(select coalesce(jsonb_agg(x order by x->>'at' desc),'[]') from (
       select jsonb_build_object('id',a.id,'at',a.done_at,'mine',a.thief=me.id,'who',public.dv_public(w),'state',a.state,'bag',a.bag,'fine',a.fine,'back',a.back_of is not null,'avenged',a.avenged,'new',a.victim=me.id and not a.told) x
       from public.dv_raids a join public.dv_towns w on w.id=case when a.thief=me.id then a.victim else a.thief end
       where (a.thief=me.id or a.victim=me.id) and (a.state='caught' or a.state='home' and a.bag<>'{}') and (a.done_at>now()-interval '14 days' or a.victim=me.id and not a.told)
       order by (a.victim=me.id and not a.told) desc,a.done_at desc limit 40) y));
  end if;

  if p_do='list' then
    return jsonb_build_object('code',me.code,'friends',(select coalesce(jsonb_agg(public.dv_public(f)||jsonb_build_object('why',public.dv_block(me.id,f))),'[]') from (select w.* from public.dv_friends d join public.dv_towns w on w.id=d.b where d.a=me.id order by w.seen_at desc limit 50) f),
     'towns',(select coalesce(jsonb_agg(z.x),'[]') from (select public.dv_public(c::public.dv_towns) x from (
        select w.* from (select * from public.dv_towns where not npc and pop>=14 and id<>me.id and seen_at>now()-interval '14 days' order by seen_at desc limit 300) w union all select * from public.dv_towns where npc) c
        where public.dv_block(me.id,c::public.dv_towns) is null and not exists(select 1 from public.dv_friends d where d.a=me.id and d.b=c.id)
        order by c.npc,(c.pop not between me.pop*.4 and me.pop*2.5),random() limit 6) z));
  end if;

  if p_do='friend' then
    select * into t from public.dv_towns where code=upper(trim(p_a->>'code')) and not npc;
    if t.id is null then return '{"err":"none"}'; end if;
    if t.id=me.id then return '{"err":"self"}'; end if;
    if (select count(*) from public.dv_friends where a=me.id)>=50 or (select count(*) from public.dv_friends where a=t.id)>=50 then return '{"err":"full"}'; end if;
    insert into public.dv_friends(a,b) values(me.id,t.id),(t.id,me.id) on conflict do nothing;
    return public.dv_public(t);
  end if;
  if p_do='unfriend' then
    delete from public.dv_friends where (a=me.id and b=(p_a->>'id')::uuid) or (b=me.id and a=(p_a->>'id')::uuid); return '{"ok":true}';
  end if;

  if p_do='start' then
    select * into t from public.dv_towns where id=(p_a->>'id')::uuid;
    if t.id is null then return '{"err":"none"}'; end if;
    if p_a?'back' then
      select * into o from public.dv_raids where id=(p_a->>'back')::bigint and victim=me.id and thief=t.id and state='home' and bag<>'{}' and not avenged for update;
      if o.id is null then return '{"err":"done"}'; end if;
    end if;
    bk:=o.id is not null;
    if not bk then
      if (select count(*) from public.dv_raids where thief=me.id and back_of is null and at>now()-interval '24 hours')>=10 then return '{"err":"day"}'; end if;
      h:=public.dv_block(me.id,t); if h is not null then return jsonb_build_object('err',h); end if;
    end if;
    update public.dv_raids set state='left',done_at=now() where thief=me.id and state='on';
    s:='[]';
    if bk then s:=jsonb_build_array(jsonb_build_object('k','mine','b',o.bag)); update public.dv_raids set avenged=true where id=o.id; end if;
    v:=least(100+60*t.tier,ceil(t.coins*.05)); if v>=5 then s:=s||jsonb_build_object('k','coin','n',v); end if;
    select s||coalesce(jsonb_agg(jsonb_build_object('k',g,'n',least(5,ceil((t.stock->>g)::numeric*.15)))),'[]') into s
      from (select g from unnest(array['snack','pillow','jam','popcorn','berry','corn']) with ordinality u(g,i) where coalesce((t.stock->>g)::numeric,0)>=1 order by i limit 3) z;
    if s='[]' then return '{"err":"empty"}'; end if;
    insert into public.dv_raids(thief,victim,back_of,spots,risk) values(me.id,t.id,o.id,s,least(.6,.06+.025*t.guard)*case when bk then .5 else 1 end) returning * into r;
    return public.dv_raid_view(r)||jsonb_build_object('town',public.dv_public(t),'snap',t.snap);
  end if;

  if p_do in('grab','leave') then
    select * into r from public.dv_raids where id=(p_a->>'raid')::bigint and thief=me.id for update;
    if r.id is null then return '{"err":"none"}'; end if;
    if r.state<>'on' then return public.dv_raid_view(r); end if;
    if p_do='grab' and r.n=public.dv_num(p_a->'n',-1,99) then
      v:=public.dv_num(p_a->'spot',0,9); s:=r.spots->v;
      if s is null or s?'x' then return public.dv_raid_view(r); end if;
      select * into t from public.dv_towns where id=r.victim;
      if random()<r.risk then
        select 30+40*t.tier+coalesce(sum(value::numeric*case key when 'coin' then 1 when 'corn' then 5 when 'popcorn' then 16 when 'berry' then 9 when 'jam' then 36 when 'pillow' then 40 else 150 end),0)*.5 into q from jsonb_each_text(r.bag);
        update public.dv_raids set state='caught',n=r.n+1,bag='{}',fine=least(300,q,greatest(10,me.coins/4)),done_at=now() where id=r.id returning * into r;
        return public.dv_raid_view(r);
      end if;
      j:=r.bag;
      for k,q in select key,value::numeric from jsonb_each_text(coalesce(s->'b',jsonb_build_object(s->>'k',s->'n'))) loop j:=jsonb_set(j,array[k],to_jsonb(coalesce((j->>k)::numeric,0)+q)); end loop;
      update public.dv_raids set n=r.n+1,bag=j,spots=jsonb_set(r.spots,array[v::text,'x'],'1'),risk=least(.7,r.risk+case when r.back_of is null then .05 else .025 end) where id=r.id returning * into r;
      if exists(select 1 from jsonb_array_elements(r.spots) e where not e?'x') then return public.dv_raid_view(r); end if;
    elsif p_do='grab' then return public.dv_raid_view(r); end if;
    update public.dv_raids set state='home',done_at=now() where id=r.id returning * into r;
    if r.bag<>'{}' then
      update public.dv_towns w set coins=greatest(0,w.coins-coalesce((r.bag->>'coin')::bigint,0)),
        stock=(select coalesce(jsonb_object_agg(key,greatest(0,value::numeric-coalesce((r.bag->>key)::numeric,0))),'{}') from jsonb_each_text(w.stock)) where w.id=r.victim and not w.npc;
    end if;
    return public.dv_raid_view(r);
  end if;
  raise exception 'bad request';
end $$;
revoke all on function public.dv_num(jsonb,numeric,numeric),public.dv_public(public.dv_towns),public.dv_raid_view(public.dv_raids),public.dv_block(uuid,public.dv_towns),public.dv_call(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.dv_call(uuid,text,text,jsonb) to anon,authenticated;
