-- The raid row is the common settlement boundary for both owners.
alter table public.isle_raids add column income_key text, add column request_key uuid,
  add column captured_info jsonb;
create unique index isle_raids_request on public.isle_raids(attacker,request_key)
  where request_key is not null;
create index isle_raids_income on public.isle_raids(defender,island,income_key) where win;

create function public.isle_stamp_capture() returns trigger
language plpgsql set search_path = public as $$
begin
  -- isle_attack already holds the defender row lock. Record actual handover time
  -- after any wait for a simultaneous sync, including attacks by older clients.
  new.created_at := clock_timestamp();
  if new.win then
    select snap->'islands'->new.island into new.captured_info from isle_players where id=new.defender;
    new.income_key := new.captured_info->>'incomeKey';
  end if;
  return new;
end $$;
create trigger isle_stamp_capture before insert on public.isle_raids
for each row execute function public.isle_stamp_capture();

create function public.isle_income_attack(p_id uuid,p_secret text,p_target uuid,p_island text,
  p_win boolean,p_loot bigint,p_request uuid) returns jsonb
language plpgsql security definer set search_path = public,extensions as $$
declare raid isle_raids; result jsonb;
begin
  perform isle_check(p_id,p_secret);
  if p_request is null then raise exception 'missing request'; end if;
  perform id from isle_players where id in (p_id,p_target) order by id for update;
  select * into raid from isle_raids where attacker=p_id and request_key=p_request;
  if raid.id is null then
    result := isle_attack(p_id,p_secret,p_target,p_island,p_win,p_loot);
    if not (result->>'ok')::boolean then return result; end if;
    update isle_raids set request_key=p_request
      where id=currval(pg_get_serial_sequence('public.isle_raids','id')) returning * into raid;
  end if;
  if raid.defender<>p_target or raid.island<>p_island or raid.win<>p_win then raise exception 'request mismatch'; end if;
  return jsonb_build_object('ok',true,'taken',raid.win,'at',raid.created_at,'info',raid.captured_info);
end $$;

create function public.isle_income_sync(p_id uuid,p_secret text,p_name text,p_lv integer,
  p_era integer,p_snap jsonb) returns jsonb
language plpgsql security definer set search_path = public,extensions as $$
declare islands jsonb := coalesce(p_snap->'islands','{}'); inbox jsonb; item record; loss isle_raids;
begin
  perform isle_check(p_id,p_secret);
  perform id from isle_players where id=p_id for update;
  -- Bind old, unread captures on first upgraded sync. The same result survives
  -- a dropped response, while a newly acquired island has a fresh key.
  for item in select * from jsonb_each(islands) loop
    update isle_raids set income_key=item.value->>'incomeKey'
      where defender=p_id and island=item.key and win and not seen and income_key is null
        and coalesce((item.value->>'legacyIncome')::boolean,false);
    select * into loss from isle_raids where defender=p_id and island=item.key and win
      and income_key=item.value->>'incomeKey' order by created_at limit 1;
    if loss.id is not null then islands := islands-item.key; end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('island',island,'win',win,'by',attacker_name,
    'at',created_at,'incomeKey',income_key) order by created_at),'[]') into inbox
    from isle_raids where defender=p_id and (not seen or
      (win and income_key=p_snap->'islands'->island->>'incomeKey'));
  update isle_raids set seen=true where defender=p_id and not seen;
  update isle_players set name=left(coalesce(nullif(trim(p_name),''),name),24),
    lv=greatest(1,least(p_lv,99)),era=greatest(0,least(p_era,9)),
    snap=jsonb_build_object('islands',islands),updated_at=clock_timestamp() where id=p_id;
  return jsonb_build_object('inbox',inbox,'through',clock_timestamp());
end $$;
