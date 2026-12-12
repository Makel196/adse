-- Per-instance presence: closing an old tab must not clear another active device.
begin;
create table if not exists public.adse_presence_sessions (
  user_id uuid not null references public.adse_members(user_id) on delete cascade,
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  instance_id uuid not null,
  last_seen_at timestamptz not null default now(),
  active_until timestamptz not null,
  primary key (user_id, instance_id)
);
create index if not exists adse_presence_sessions_room_user_idx
  on public.adse_presence_sessions(room_id, user_id, active_until);
alter table public.adse_presence_sessions enable row level security;
revoke all on public.adse_presence_sessions from public, anon, authenticated;

create or replace function public.adse_my_room()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', mine.room_id,
    'partner', mine.partner,
    'revision', s.revision,
    'serverNow', now(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
      'userId', m.user_id, 'partner', m.partner, 'lastSeenAt', m.last_seen_at,
      'activeUntil', (select max(ps.active_until) from public.adse_presence_sessions ps
        where ps.user_id = m.user_id and ps.room_id = m.room_id)
    ) order by m.partner), '[]'::jsonb) from public.adse_members m where m.room_id = mine.room_id)
  ) from public.adse_members mine join public.adse_states s on s.room_id = mine.room_id
    where mine.user_id = auth.uid();
$$;

-- Drop only the obsolete overload; no stored data is removed.
drop function if exists public.adse_touch_presence(uuid, boolean);
create or replace function public.adse_touch_presence(
  p_room uuid, p_active boolean default true, p_instance uuid default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_instance uuid := coalesce(p_instance, '00000000-0000-4000-8000-000000000000'::uuid);
  v_now timestamptz := clock_timestamp();
begin
  -- Lock the caller's membership so parallel tabs serialize their aggregate update.
  perform 1 from public.adse_members where user_id = v_user and room_id = p_room for update;
  if not found then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  -- Bounded retention; stale rows never count as online and are removed on activity.
  delete from public.adse_presence_sessions where user_id = v_user and active_until < v_now - interval '1 day';
  insert into public.adse_presence_sessions(user_id, room_id, instance_id, last_seen_at, active_until)
    values(v_user, p_room, v_instance, v_now, case when p_active then v_now + interval '45 seconds' else v_now end)
    on conflict(user_id, instance_id) do update set room_id = excluded.room_id,
      last_seen_at = excluded.last_seen_at, active_until = excluded.active_until;
  update public.adse_members set last_seen_at = greatest(coalesce(last_seen_at, v_now), v_now),
    active_until = (select max(ps.active_until) from public.adse_presence_sessions ps
      where ps.user_id = v_user and ps.room_id = p_room)
    where user_id = v_user and room_id = p_room;
  return public.adse_my_room();
end;
$$;
revoke all on function public.adse_my_room(), public.adse_touch_presence(uuid,boolean,uuid) from public, anon;
grant execute on function public.adse_my_room(), public.adse_touch_presence(uuid,boolean,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
