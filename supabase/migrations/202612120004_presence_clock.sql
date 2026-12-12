-- Anchor presence snapshots after the heartbeat write, using the current server clock.
begin;
create or replace function public.adse_my_room()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', mine.room_id,
    'partner', mine.partner,
    'revision', s.revision,
    'serverNow', clock_timestamp(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
      'userId', m.user_id, 'partner', m.partner, 'lastSeenAt', m.last_seen_at,
      'activeUntil', (select max(ps.active_until) from public.adse_presence_sessions ps
        where ps.user_id = m.user_id and ps.room_id = m.room_id)
    ) order by m.partner), '[]'::jsonb) from public.adse_members m where m.room_id = mine.room_id)
  ) from public.adse_members mine join public.adse_states s on s.room_id = mine.room_id
    where mine.user_id = auth.uid();
$$;
notify pgrst, 'reload schema';
commit;
