-- ADSE private two-person rooms. Run in Supabase SQL Editor as the project owner.
-- This migration preserves legacy data, but closes the unsafe anonymous prototype.
-- Browser clients use the publishable key plus their own Supabase Auth session.
begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.adse_rooms (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create table if not exists public.adse_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  partner text not null check (partner in ('adil', 'sevgi')),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz,
  active_until timestamptz,
  unique (room_id, partner)
);
create index if not exists adse_members_room_id_idx on public.adse_members(room_id);
create table if not exists public.adse_states (
  room_id uuid primary key references public.adse_rooms(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.adse_invites (
  room_id uuid primary key references public.adse_rooms(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz
);

alter table public.adse_rooms enable row level security;
alter table public.adse_members enable row level security;
alter table public.adse_states enable row level security;
alter table public.adse_invites enable row level security;
revoke all on public.adse_rooms, public.adse_members, public.adse_states, public.adse_invites from public, anon, authenticated;
grant select on public.adse_rooms, public.adse_members, public.adse_states to authenticated;

create or replace function public.adse_is_member(p_room uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.adse_members m where m.room_id = p_room and m.user_id = auth.uid()
  );
$$;
revoke all on function public.adse_is_member(uuid) from public, anon;
grant execute on function public.adse_is_member(uuid) to authenticated;

drop policy if exists adse_rooms_member_read on public.adse_rooms;
create policy adse_rooms_member_read on public.adse_rooms for select to authenticated
  using (public.adse_is_member(id));
drop policy if exists adse_members_member_read on public.adse_members;
create policy adse_members_member_read on public.adse_members for select to authenticated
  using (public.adse_is_member(room_id));
drop policy if exists adse_states_member_read on public.adse_states;
create policy adse_states_member_read on public.adse_states for select to authenticated
  using (public.adse_is_member(room_id));

create or replace function public.adse_my_room()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', mine.room_id,
    'partner', mine.partner,
    'revision', s.revision,
    'serverNow', now(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
      'userId', m.user_id, 'partner', m.partner,
      'lastSeenAt', m.last_seen_at, 'activeUntil', m.active_until
    ) order by m.partner), '[]'::jsonb) from public.adse_members m where m.room_id = mine.room_id)
  ) from public.adse_members mine join public.adse_states s on s.room_id = mine.room_id
    where mine.user_id = auth.uid();
$$;

create or replace function public.adse_validate_payload(p_payload jsonb)
returns void language plpgsql immutable set search_path = ''
as $$
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 2097152 then
    raise exception 'Geçersiz veya çok büyük uygulama verisi.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.adse_validate_payload(jsonb) from public, anon, authenticated;

create or replace function public.adse_create_room(p_partner text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room uuid;
  v_token text;
begin
  if v_user is null then raise exception 'Önce hesabına giriş yap.' using errcode = '42501'; end if;
  if p_partner not in ('adil', 'sevgi') or p_partner is null then
    raise exception 'Geçerli bir profil seç.' using errcode = '22023';
  end if;
  if exists (select 1 from public.adse_members where user_id = v_user) then
    raise exception 'Zaten bir ortak alana bağlısın.' using errcode = '23505';
  end if;
  perform public.adse_validate_payload(p_payload);
  insert into public.adse_rooms(created_by) values(v_user) returning id into v_room;
  insert into public.adse_members(user_id, room_id, partner) values(v_user, v_room, p_partner);
  insert into public.adse_states(room_id, payload) values(v_room, p_payload);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.adse_invites(room_id, token_hash, expires_at)
    values(v_room, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days');
  return jsonb_build_object('room', public.adse_my_room(), 'inviteToken', v_token);
end;
$$;

create or replace function public.adse_rotate_invite()
returns text language plpgsql security definer set search_path = ''
as $$
declare v_room uuid; v_token text;
begin
  select room_id into v_room from public.adse_members where user_id = auth.uid();
  if v_room is null then raise exception 'Önce ortak alanını oluştur.' using errcode = '42501'; end if;
  -- Lock the room, serializing joins and invitation replacement.
  perform 1 from public.adse_rooms where id = v_room for update;
  if (select count(*) from public.adse_members where room_id = v_room) <> 1 then
    raise exception 'Ortak alanınız zaten iki kişilik.' using errcode = '22023';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.adse_invites(room_id, token_hash, expires_at, used_at)
    values(v_room, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days', null)
    on conflict(room_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at, used_at = null;
  return v_token;
end;
$$;

create or replace function public.adse_join_room(p_invite_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_room uuid;
  v_partner text;
begin
  if v_user is null then raise exception 'Önce hesabına giriş yap.' using errcode = '42501'; end if;
  if p_invite_token is null or p_invite_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Davet bağlantısı geçersiz veya süresi dolmuş.' using errcode = '22023';
  end if;
  select room_id into v_room from public.adse_invites
    where token_hash = encode(extensions.digest(p_invite_token, 'sha256'), 'hex');
  if v_room is null then raise exception 'Davet bağlantısı geçersiz veya süresi dolmuş.' using errcode = '22023'; end if;
  perform 1 from public.adse_rooms where id = v_room for update;
  -- Recheck after the room lock; a rotation or another join may have won.
  if not exists (select 1 from public.adse_invites where room_id = v_room
    and token_hash = encode(extensions.digest(p_invite_token, 'sha256'), 'hex')
    and expires_at > now() and used_at is null) then
    raise exception 'Davet bağlantısı geçersiz veya süresi dolmuş.' using errcode = '22023';
  end if;
  if exists(select 1 from public.adse_members where user_id = v_user) then
    raise exception 'Bu hesap zaten bir ortak alana bağlı.' using errcode = '23505';
  end if;
  if (select count(*) from public.adse_members where room_id = v_room) <> 1 then
    raise exception 'Ortak alanınız zaten iki kişilik.' using errcode = '22023';
  end if;
  select case when partner = 'adil' then 'sevgi' else 'adil' end into v_partner
    from public.adse_members where room_id = v_room;
  insert into public.adse_members(user_id, room_id, partner) values(v_user, v_room, v_partner);
  update public.adse_invites set used_at = now() where room_id = v_room;
  return public.adse_my_room();
end;
$$;

create or replace function public.adse_read_state(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.adse_is_member(p_room) then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  return (select jsonb_build_object('payload', payload, 'revision', revision) from public.adse_states where room_id = p_room);
end;
$$;

create or replace function public.adse_write_state(p_room uuid, p_expected_revision bigint, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_revision bigint;
begin
  if not public.adse_is_member(p_room) then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  perform public.adse_validate_payload(p_payload);
  update public.adse_states set payload = p_payload, revision = revision + 1, updated_at = now()
    where room_id = p_room and revision = p_expected_revision returning revision into v_revision;
  if found then return jsonb_build_object('applied', true, 'revision', v_revision); end if;
  return jsonb_build_object('applied', false, 'revision', (select revision from public.adse_states where room_id = p_room));
end;
$$;

create or replace function public.adse_touch_presence(p_room uuid, p_active boolean default true)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  update public.adse_members set last_seen_at = now(),
    active_until = case when p_active then now() + interval '45 seconds' else now() end
    where user_id = auth.uid() and room_id = p_room;
  if not found then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  return public.adse_my_room();
end;
$$;

-- The helper rejects invalid topic strings instead of casting untrusted input blindly.
create or replace function public.adse_can_access_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_topic is null or p_topic !~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return public.adse_is_member(substring(p_topic from 6)::uuid);
end;
$$;

revoke all on function public.adse_my_room(), public.adse_create_room(text,jsonb), public.adse_rotate_invite(),
  public.adse_join_room(text), public.adse_read_state(uuid), public.adse_write_state(uuid,bigint,jsonb),
  public.adse_touch_presence(uuid,boolean), public.adse_can_access_topic(text) from public, anon;
grant execute on function public.adse_my_room(), public.adse_create_room(text,jsonb), public.adse_rotate_invite(),
  public.adse_join_room(text), public.adse_read_state(uuid), public.adse_write_state(uuid,bigint,jsonb),
  public.adse_touch_presence(uuid,boolean), public.adse_can_access_topic(text) to authenticated;

-- Realtime private channels are authorized by the same room membership.
drop policy if exists adse_private_realtime_read on realtime.messages;
create policy adse_private_realtime_read on realtime.messages for select to authenticated
  using (extension in ('presence', 'broadcast') and public.adse_can_access_topic(realtime.topic()));
drop policy if exists adse_private_realtime_write on realtime.messages;
create policy adse_private_realtime_write on realtime.messages for insert to authenticated
  with check (extension in ('presence', 'broadcast') and public.adse_can_access_topic(realtime.topic()));

do $$
begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'adse_members') then
      alter publication supabase_realtime add table public.adse_members;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'adse_states') then
      alter publication supabase_realtime add table public.adse_states;
    end if;
  end if;
  if to_regclass('public.couple_rooms') is not null then
    execute 'drop policy if exists couple_rooms_read on public.couple_rooms';
    execute 'drop policy if exists couple_rooms_write on public.couple_rooms';
    execute 'drop policy if exists couple_rooms_update on public.couple_rooms';
    execute 'revoke all on public.couple_rooms from public, anon, authenticated';
    execute 'alter table public.couple_rooms enable row level security';
  end if;
end;
$$;

commit;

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

-- Optional one-use device recovery capability. No email, password or shared master key.
begin;
create table if not exists public.adse_device_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  partner text not null check (partner in ('adil', 'sevgi')),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null
);
create unique index if not exists adse_recovery_active_seat_idx
  on public.adse_device_recovery(room_id, partner) where used_at is null;
alter table public.adse_device_recovery enable row level security;
revoke all on public.adse_device_recovery from public, anon, authenticated;

create or replace function public.adse_make_recovery_key()
returns text language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_room uuid; v_partner text; v_token text;
begin
  select room_id into v_room from public.adse_members where user_id = v_user;
  if v_room is null then raise exception 'Önce ortak alanına bağlan.' using errcode = '42501'; end if;
  perform 1 from public.adse_rooms where id = v_room for update;
  select partner into v_partner from public.adse_members where user_id = v_user and room_id = v_room;
  if v_partner is null then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  -- Invalidate any stale capability belonging to an earlier identity for this same seat.
  update public.adse_device_recovery set used_at = now()
    where room_id = v_room and partner = v_partner and user_id <> v_user and used_at is null;
  insert into public.adse_device_recovery(user_id, room_id, partner, token_hash, created_at, used_at, redeemed_by)
    values(v_user, v_room, v_partner, encode(extensions.digest(v_token, 'sha256'), 'hex'), now(), null, null)
    on conflict(user_id) do update set room_id = excluded.room_id, partner = excluded.partner,
      token_hash = excluded.token_hash, created_at = excluded.created_at, used_at = null, redeemed_by = null;
  return v_token;
end;
$$;

create or replace function public.adse_recover_device(p_recovery_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_new_user uuid := auth.uid(); v_old_user uuid; v_room uuid; v_partner text;
  v_joined timestamptz; v_hash text;
begin
  if v_new_user is null then raise exception 'Önce bu cihazı bağla.' using errcode = '42501'; end if;
  if p_recovery_token is null or p_recovery_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023';
  end if;
  v_hash := encode(extensions.digest(p_recovery_token, 'sha256'), 'hex');
  select room_id into v_room from public.adse_device_recovery where token_hash = v_hash and used_at is null;
  if v_room is null then raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023'; end if;
  -- Same room-first lock order as invite rotation and key generation.
  perform 1 from public.adse_rooms where id = v_room for update;
  select user_id, partner into v_old_user, v_partner from public.adse_device_recovery
    where token_hash = v_hash and room_id = v_room and used_at is null for update;
  if v_old_user is null then raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023'; end if;
  if exists(select 1 from public.adse_members where user_id = v_new_user) then
    raise exception 'Bu cihaz zaten bir ortak alana bağlı.' using errcode = '22023';
  end if;
  select joined_at into v_joined from public.adse_members
    where user_id = v_old_user and room_id = v_room and partner = v_partner for update;
  if v_joined is null then raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023'; end if;
  update public.adse_device_recovery set used_at = now(), redeemed_by = v_new_user where user_id = v_old_user;
  -- The FK removes only the old identity's live presence sessions; shared room/state is untouched.
  delete from public.adse_members where user_id = v_old_user and room_id = v_room;
  insert into public.adse_members(user_id, room_id, partner, joined_at)
    values(v_new_user, v_room, v_partner, v_joined);
  return public.adse_my_room();
end;
$$;
revoke all on function public.adse_make_recovery_key(), public.adse_recover_device(text) from public, anon;
grant execute on function public.adse_make_recovery_key(), public.adse_recover_device(text) to authenticated;
notify pgrst, 'reload schema';
commit;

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
