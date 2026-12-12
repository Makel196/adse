-- Run after migration 003. Temporary Auth users/data are rolled back.
begin;
insert into auth.users(id, email) values
 ('b0000000-0000-4000-8000-000000000001', 'adse-recover-old@example.invalid'),
 ('b0000000-0000-4000-8000-000000000002', 'adse-recover-partner@example.invalid'),
 ('b0000000-0000-4000-8000-000000000003', 'adse-recover-new@example.invalid'),
 ('b0000000-0000-4000-8000-000000000004', 'adse-recover-other-room@example.invalid');
set local role authenticated;
do $$
declare v_created jsonb; v_room uuid; v_invite text; v_key_old text; v_key text; v_recovered jsonb;
begin
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000001',true);
 v_created := public.adse_create_room('adil','{"version":1,"test":"shared-state-kept"}'::jsonb);
 v_room := (v_created->'room'->>'id')::uuid; v_invite := v_created->>'inviteToken';
 v_key_old := public.adse_make_recovery_key(); v_key := public.adse_make_recovery_key();
 if length(v_key) <> 64 or v_key = v_key_old then raise exception 'FAIL: recovery key rotation'; end if;
 perform public.adse_touch_presence(v_room,true,'c0000000-0000-4000-8000-000000000001');
 begin
   perform 1 from public.adse_device_recovery;
   raise exception 'FAIL: recovery hashes exposed';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000002',true);
 perform public.adse_join_room(v_invite);
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000004',true);
 perform public.adse_create_room('sevgi','{"version":1}'::jsonb);
 begin
   perform public.adse_recover_device(v_key);
   raise exception 'FAIL: another room member moved seats';
 exception when invalid_parameter_value then null; end;
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000003',true);
 begin
   perform public.adse_recover_device(v_key_old);
   raise exception 'FAIL: rotated key accepted';
 exception when invalid_parameter_value then null; end;
 v_recovered := public.adse_recover_device(v_key);
 if v_recovered->>'partner' <> 'adil' or (v_recovered->>'id')::uuid <> v_room then raise exception 'FAIL: wrong seat recovered'; end if;
 if jsonb_array_length(v_recovered->'members') <> 2 then raise exception 'FAIL: member count changed'; end if;
 if public.adse_read_state(v_room)->'payload'->>'test' <> 'shared-state-kept' then raise exception 'FAIL: shared data changed'; end if;
 if exists(select 1 from jsonb_array_elements(v_recovered->'members') m where m->>'userId'='b0000000-0000-4000-8000-000000000001') then raise exception 'FAIL: old identity retained'; end if;
 if exists(select 1 from jsonb_array_elements(v_recovered->'members') m where m->>'partner'='adil' and m->>'activeUntil' is not null) then raise exception 'FAIL: old presence retained'; end if;
 begin
   perform public.adse_recover_device(v_key);
   raise exception 'FAIL: recovery key reused';
 exception when invalid_parameter_value then null; end;
 if length(public.adse_make_recovery_key()) <> 64 then raise exception 'FAIL: new device cannot create its own recovery'; end if;
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000001',true);
 if public.adse_is_member(v_room) or public.adse_can_access_topic('room:'||v_room::text) then raise exception 'FAIL: old identity still authorized'; end if;
 begin
   perform public.adse_read_state(v_room);
   raise exception 'FAIL: old identity reads future state';
 exception when insufficient_privilege then null; end;
 begin
   perform public.adse_make_recovery_key();
   raise exception 'FAIL: old identity rotates current recovery';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','b0000000-0000-4000-8000-000000000002',true);
 if public.adse_my_room()->>'partner' <> 'sevgi' then raise exception 'FAIL: partner identity changed'; end if;
 if public.adse_read_state(v_room)->'payload'->>'test' <> 'shared-state-kept' then raise exception 'FAIL: partner lost shared state'; end if;
 raise notice 'ADSE device recovery: rotation, fixed seat, single use, old-access revocation and data preservation passed.';
end;
$$;
set local role anon;
do $$
begin
 begin
   perform public.adse_make_recovery_key();
   raise exception 'FAIL: anonymous database role can issue recovery';
 exception when insufficient_privilege then null; end;
end;
$$;
rollback;
