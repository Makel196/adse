-- Optional transactional permission test. Run AFTER schema.sql in SQL Editor.
-- The three temporary Auth users and all room data are rolled back at the end.
begin;
insert into auth.users(id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'adse-test-a@example.invalid'),
  ('a0000000-0000-4000-8000-000000000002', 'adse-test-b@example.invalid'),
  ('a0000000-0000-4000-8000-000000000003', 'adse-test-outsider@example.invalid');
set local role authenticated;
do $$
declare
  v_created jsonb; v_room uuid; v_token text; v_joined jsonb; v_result jsonb;
begin
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
  v_created := public.adse_create_room('adil', '{"version":1}'::jsonb);
  v_room := (v_created->'room'->>'id')::uuid; v_token := v_created->>'inviteToken';
  if not public.adse_is_member(v_room) then raise exception 'FAIL: creator is not a member'; end if;
  if length(v_token) <> 64 then raise exception 'FAIL: weak invite token'; end if;
  begin
    perform 1 from public.adse_invites;
    raise exception 'FAIL: member can read invite hashes';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000003', true);
  if exists(select 1 from public.adse_rooms where id = v_room) then raise exception 'FAIL: outsider reads room'; end if;
  if exists(select 1 from public.adse_states where room_id = v_room) then raise exception 'FAIL: outsider reads state'; end if;
  if public.adse_can_access_topic('room:' || v_room::text) then raise exception 'FAIL: outsider realtime access'; end if;
  begin
    perform public.adse_read_state(v_room);
    raise exception 'FAIL: outsider RPC access';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
  v_joined := public.adse_join_room(v_token);
  if v_joined->>'partner' <> 'sevgi' then raise exception 'FAIL: inviter role can be impersonated'; end if;
  if jsonb_array_length(v_joined->'members') <> 2 then raise exception 'FAIL: expected exactly two members'; end if;
  v_result := public.adse_write_state(v_room, 0, '{"version":1,"test":"first"}'::jsonb);
  if not (v_result->>'applied')::boolean then raise exception 'FAIL: valid CAS write rejected'; end if;
  v_result := public.adse_write_state(v_room, 0, '{"version":1,"test":"stale"}'::jsonb);
  if (v_result->>'applied')::boolean then raise exception 'FAIL: stale CAS write accepted'; end if;
  if public.adse_read_state(v_room)->'payload'->>'test' <> 'first' then raise exception 'FAIL: CAS overwrote newer state'; end if;
  -- The legacy two-argument call remains compatible, but closes only its own legacy instance.
  perform public.adse_touch_presence(v_room, false);
  perform public.adse_touch_presence(v_room, true, 'd0000000-0000-4000-8000-000000000001'::uuid);
  perform public.adse_touch_presence(v_room, true, 'd0000000-0000-4000-8000-000000000002'::uuid);
  perform public.adse_touch_presence(v_room, false, 'd0000000-0000-4000-8000-000000000001'::uuid);
  if not exists(select 1 from jsonb_array_elements(public.adse_my_room()->'members') m
    where m->>'userId' = auth.uid()::text and (m->>'activeUntil')::timestamptz > clock_timestamp()) then
    raise exception 'FAIL: closing one tab cleared another active device';
  end if;
  perform public.adse_touch_presence(v_room, false, 'd0000000-0000-4000-8000-000000000002'::uuid);
  if exists(select 1 from jsonb_array_elements(public.adse_my_room()->'members') m
    where m->>'userId' = auth.uid()::text and (m->>'activeUntil')::timestamptz > clock_timestamp()) then
    raise exception 'FAIL: all closed sessions still show online';
  end if;
  if not public.adse_can_access_topic('room:' || v_room::text) then raise exception 'FAIL: member private realtime rejected'; end if;
  if public.adse_can_access_topic('room:invalid') then raise exception 'FAIL: invalid topic accepted'; end if;
  begin
    update public.adse_members set partner = 'adil' where user_id = auth.uid();
    raise exception 'FAIL: direct role update allowed';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000003', true);
  begin
    perform public.adse_join_room(v_token);
    raise exception 'FAIL: third member joined';
  exception when invalid_parameter_value then null; end;
  raise notice 'ADSE authenticated membership, invitation, CAS and realtime permission checks passed.';
end;
$$;
set local role anon;
do $$
begin
  begin
    perform public.adse_my_room();
    raise exception 'FAIL: anonymous RPC allowed';
  exception when insufficient_privilege then null; end;
  raise notice 'ADSE anonymous access check passed.';
end;
$$;
rollback;
