-- Run after migration 007. Temporary Auth users/data are rolled back.
begin;
insert into auth.users(id, email) select ('d0000000-0000-4000-8000-00000000000'||i)::uuid, 'adse-safety-'||i||'@example.invalid' from generate_series(1,4) i;
create function pg_temp.act(i integer) returns void language sql as
  $$ select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-00000000000'||i,true) $$;
set local role authenticated;
do $$
declare v jsonb; v_room uuid; v_new uuid; v_invite text; v_key text; v_state jsonb;
  v_payload jsonb := '{"version":1,"lastModifiedAt":10,"partnerProfiles":{"adil":{"name":"Bir","updatedAt":1},"sevgi":{"name":"İki","updatedAt":1}},
    "partnerStatuses":{"adil":{"mood":"mutlu","message":"gizli-durum","updatedAt":1},"sevgi":{"mood":"mutlu","message":"kalan-durum","updatedAt":1}},
    "loveNotes":[{"id":"a","author":"adil","text":"gizli-not","createdAt":"2026-12-01","updatedAt":1},{"id":"b","author":"sevgi","text":"kalan-not","createdAt":"2026-12-01","updatedAt":1,"reactions":{"adil":{"id":"love","at":1}}}],
    "movies":[{"id":"m","title":"Ortak film","addedBy":"adil","ratings":{"adil":4,"sevgi":5},"updatedAt":1}],
    "quizRounds":[{"id":"q","author":"adil","question":"gizli-soru","secretAnswer":"gizli-cevap","options":["gizli-cevap","x"],"updatedAt":1}],
    "challenges":[{"id":"w","stepRace":{"startedAt":1,"entries":{"adil":{"total":9000,"measuredAt":2},"sevgi":{"total":8000,"measuredAt":2}}}}]}';
begin
 perform pg_temp.act(1); v := public.adse_create_room('adil', v_payload);
 v_room := (v->'room'->>'id')::uuid; v_invite := v->>'inviteToken';
 begin perform public.adse_block_partner(v_room); raise exception 'FAIL: blocked nobody'; exception when invalid_parameter_value then null; end;
 perform pg_temp.act(2); perform public.adse_join_room(v_invite);
 -- Private tables and helpers stay closed.
 begin perform 1 from public.adse_reports; raise exception 'FAIL: reports readable'; exception when insufficient_privilege then null; end;
 begin perform public.adse_erase_user('d0000000-0000-4000-8000-000000000001'); raise exception 'FAIL: anyone can erase'; exception when insufficient_privilege then null; end;
 perform pg_temp.act(3);
 begin perform public.adse_report_partner(v_room,'spam'); raise exception 'FAIL: outsider reports'; exception when insufficient_privilege then null; end;
 begin perform public.adse_block_partner(v_room); raise exception 'FAIL: outsider blocks'; exception when insufficient_privilege then null; end;
 -- Reports quote only the other person's existing content.
 perform pg_temp.act(2);
 perform public.adse_report_partner(v_room,'harassment','  ayrıntı ','a');
 begin perform public.adse_report_partner(v_room,'spam','','b'); raise exception 'FAIL: own note reported'; exception when invalid_parameter_value then null; end;
 begin perform public.adse_report_partner(v_room,'invalid'); raise exception 'FAIL: unknown reason'; exception when check_violation then null; end;
 for i in 2..10 loop perform public.adse_report_partner(v_room,'spam'); end loop;
 begin perform public.adse_report_partner(v_room,'spam'); raise exception 'FAIL: no report limit'; exception when invalid_parameter_value then null; end;
 -- Blocking: caller keeps everything in a new world, partner keeps shared lists only.
 perform pg_temp.act(1); v_key := public.adse_make_recovery_key();
 v := public.adse_block_partner(v_room); v_new := (v->>'id')::uuid;
 if v_new = v_room or v->>'partner' <> 'adil' or jsonb_array_length(v->'members') <> 1 then raise exception 'FAIL: block world'; end if;
 if public.adse_read_state(v_new)->'payload' <> v_payload then raise exception 'FAIL: blocker lost data'; end if;
 if public.adse_can_access_topic('room:'||v_room) then raise exception 'FAIL: blocker still in old channel'; end if;
 begin perform public.adse_delete_with_key(v_key); raise exception 'FAIL: old key survives a block'; exception when invalid_parameter_value then null; end;
 v_invite := public.adse_rotate_invite();
 perform pg_temp.act(2);
 if public.adse_is_member(v_new) or public.adse_can_access_topic('room:'||v_new) then raise exception 'FAIL: blocked person reaches the new world'; end if;
 v_state := public.adse_read_state(v_room)->'payload';
 if v_state::text like '%gizli%' or v_state::text like '%9000%' or v_state->'movies'->0->'ratings' ? 'adil' then raise exception 'FAIL: personal data left: %', v_state; end if;
 if v_state::text not like '%kalan-not%' or v_state::text not like '%kalan-durum%' or v_state::text not like '%Ortak film%' or v_state::text not like '%8000%' then raise exception 'FAIL: partner data lost'; end if;
 -- A single member can still move phones; deleting then removes the old identity as well.
 v_key := public.adse_make_recovery_key();
 perform pg_temp.act(4); perform public.adse_recover_device(v_key);
 if (public.adse_my_room()->>'id')::uuid <> v_room then raise exception 'FAIL: single member world lost while moving phones'; end if;
 perform public.adse_delete_account(v_room);
 perform pg_temp.act(3); perform public.adse_join_room(v_invite);
 -- A key deletes exactly its own account, once, without a session.
 v_key := public.adse_make_recovery_key();
 perform pg_temp.act(3);
 begin perform public.adse_delete_account(v_room); raise exception 'FAIL: stale world accepted'; exception when invalid_parameter_value then null; end;
 perform public.adse_delete_with_key(v_key);
 begin perform public.adse_delete_with_key(v_key); raise exception 'FAIL: key reused'; exception when invalid_parameter_value then null; end;
 if public.adse_my_room() is not null then raise exception 'FAIL: key deletion kept membership'; end if;
 perform pg_temp.act(1);
 if public.adse_read_state(v_new)->'payload'->'partnerProfiles'->'adil'->>'name' <> 'Bir' then raise exception 'FAIL: remaining person changed'; end if;
 perform public.adse_delete_account(v_new);
 raise notice 'ADSE account safety: deletion, keys, blocking, reports and privacy passed.';
end;
$$;
reset role;
do $$ begin
 if exists(select 1 from auth.users where id::text like 'd0000000%') then raise exception 'FAIL: identities left'; end if;
 if (select count(*) from public.adse_reports where reported is null and reporter is null) < 10 then raise exception 'FAIL: reports lost or still linked'; end if;
end $$;
set constraints all immediate;
rollback;
