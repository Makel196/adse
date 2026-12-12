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

-- Durable room notifications, per-user reads, private device tokens and push outbox.
-- Live alerts follow authenticated state UPDATEs; existing records seed as silent history on first read.
begin;

create table if not exists public.adse_notifications (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  source_key text not null check (length(source_key) between 1 and 256),
  kind text not null check (kind in ('activity','release')),
  category text not null check (length(category) between 1 and 32),
  action text not null check (action in ('added','updated','deleted','summary','released')),
  title text not null check (length(title) between 1 and 160),
  body text not null check (length(body) <= 320),
  actor text check (actor in ('adil','sevgi')),
  created_at timestamptz not null default now(),
  version text,
  build_id text,
  entity_id text check (length(entity_id) between 1 and 200),
  historical boolean not null default false,
  target_tab text not null default 'home' check (target_tab in ('home','movies','savings','games','explore')),
  unique (room_id, source_key)
);
create index if not exists adse_notifications_room_recent on public.adse_notifications(room_id,created_at desc,id desc);
create table if not exists public.adse_notification_reads (
  notification_id uuid not null references public.adse_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id,user_id)
);
create table if not exists public.adse_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.adse_members(user_id) on delete cascade,
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  device_id uuid not null unique,
  binding_id uuid not null unique default gen_random_uuid(),
  token text not null unique check (length(token) between 20 and 4096 and token ~ '^[A-Za-z0-9:_-]+$'),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.adse_push_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.adse_notifications(id) on delete cascade,
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claim_token uuid,
  claimed_until timestamptz,
  status text not null default 'pending' check (status in ('pending','complete','failed')),
  created_at timestamptz not null default now()
);
create index if not exists adse_push_outbox_pending on public.adse_push_outbox(next_attempt_at) where status='pending';
create table if not exists public.adse_push_deliveries (
  notification_id uuid not null references public.adse_notifications(id) on delete cascade,
  device_id uuid not null references public.adse_push_devices(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  primary key (notification_id,device_id)
);
create table if not exists public.adse_push_config (
  singleton boolean primary key default true check (singleton),
  endpoint text not null,
  webhook_secret text not null,
  enabled boolean not null default false
);
create table if not exists public.adse_release_builds (
  build_id text primary key,
  version text not null,
  built_at timestamptz not null,
  announced_at timestamptz not null default now()
);
create table if not exists public.adse_notification_history_rooms (
  room_id uuid primary key references public.adse_rooms(id) on delete cascade,
  seeded_at timestamptz not null default now()
);
create index if not exists adse_notifications_entity on public.adse_notifications(room_id,category,entity_id) where entity_id is not null;

alter table public.adse_notifications enable row level security;
alter table public.adse_notification_reads enable row level security;
alter table public.adse_push_devices enable row level security;
alter table public.adse_push_outbox enable row level security;
alter table public.adse_push_deliveries enable row level security;
alter table public.adse_push_config enable row level security;
alter table public.adse_release_builds enable row level security;
alter table public.adse_notification_history_rooms enable row level security;
revoke all on public.adse_notifications,public.adse_notification_reads,public.adse_push_devices,
  public.adse_push_outbox,public.adse_push_deliveries,public.adse_push_config,public.adse_release_builds,
  public.adse_notification_history_rooms from public,anon,authenticated;
grant select on public.adse_notifications,public.adse_notification_reads,public.adse_push_devices to authenticated;
drop policy if exists adse_notifications_member_read on public.adse_notifications;
create policy adse_notifications_member_read on public.adse_notifications for select to authenticated using (public.adse_is_member(room_id));
drop policy if exists adse_notification_reads_own on public.adse_notification_reads;
create policy adse_notification_reads_own on public.adse_notification_reads for select to authenticated using (
  user_id=auth.uid() and exists(select 1 from public.adse_notifications n where n.id=notification_id and public.adse_is_member(n.room_id))
);
drop policy if exists adse_push_devices_own on public.adse_push_devices;
create policy adse_push_devices_own on public.adse_push_devices for select to authenticated using (user_id=auth.uid() and public.adse_is_member(room_id));

create or replace function public.adse_notification_require_room(p_room uuid)
returns void language plpgsql stable security definer set search_path=''
as $$ begin
  if auth.uid() is null or not public.adse_is_member(p_room) or not exists(
    select 1 from public.adse_members where user_id=auth.uid() and room_id=p_room
  ) then raise exception 'Bu dünyanın bildirimlerine erişimin yok.' using errcode='42501'; end if;
end $$;

create or replace function public.adse_list_notifications(p_room uuid,p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare result jsonb; begin
  perform public.adse_notification_require_room(p_room);
  perform public.adse_seed_notification_history(p_room);
  insert into public.adse_notification_reads(notification_id,user_id)
    select id,auth.uid() from public.adse_notifications where room_id=p_room and historical on conflict do nothing;
  select coalesce(jsonb_agg(item order by created_at desc,id desc),'[]'::jsonb) into result from (
    select n.id,n.created_at,jsonb_strip_nulls(jsonb_build_object(
      'id',n.id,'kind',n.kind,'category',n.category,'action',n.action,'title',n.title,'body',n.body,
      'actor',n.actor,'createdAt',n.created_at,'read',r.notification_id is not null,
      'version',n.version,'buildId',n.build_id,'targetTab',n.target_tab,'entityId',n.entity_id,'historical',n.historical
    )) || jsonb_build_object('actor',n.actor) as item
    from public.adse_notifications n left join public.adse_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
    where n.room_id=p_room order by n.created_at desc,n.id desc limit greatest(1,least(coalesce(p_limit,100),100))
  ) recent;
  return result;
end $$;

create or replace function public.adse_mark_notifications_read(p_room uuid,p_ids uuid[])
returns void language plpgsql security definer set search_path=''
as $$ begin
  perform public.adse_notification_require_room(p_room);
  if coalesce(cardinality(p_ids),0)>100 then raise exception 'Bir seferde en fazla 100 bildirim okunabilir.' using errcode='22023'; end if;
  insert into public.adse_notification_reads(notification_id,user_id)
    select n.id,auth.uid() from public.adse_notifications n where n.room_id=p_room and n.id=any(coalesce(p_ids,'{}'::uuid[]))
    on conflict do nothing;
end $$;

create or replace function public.adse_register_push_token(p_room uuid,p_token text,p_device uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare existing public.adse_push_devices%rowtype; binding uuid; begin
  perform public.adse_notification_require_room(p_room);
  if p_device is null or p_token is null or length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9:_-]+$' then
    raise exception 'Geçersiz bildirim cihazı.' using errcode='22023'; end if;
  perform 1 from public.adse_members where user_id=auth.uid() for update;
  perform pg_advisory_xact_lock(hashtextextended(p_device::text,1));
  select * into existing from public.adse_push_devices where device_id=p_device for update;
  if found and (existing.user_id<>auth.uid() or existing.room_id<>p_room) and existing.token<>p_token then
    raise exception 'Bu telefonun bildirim eşleşmesi doğrulanamadı.' using errcode='42501'; end if;
  if not exists(select 1 from public.adse_push_devices where user_id=auth.uid() and device_id=p_device) and
    (select count(*) from public.adse_push_devices where user_id=auth.uid())>=5 then
    raise exception 'En fazla beş telefonda bildirim açılabilir.' using errcode='22023'; end if;
  -- A token can belong to only the currently authenticated account on its phone.
  delete from public.adse_push_devices where token=p_token and device_id<>p_device;
  insert into public.adse_push_devices(user_id,room_id,device_id,token)
    values(auth.uid(),p_room,p_device,p_token)
    on conflict(device_id) do update set token=excluded.token,user_id=excluded.user_id,room_id=excluded.room_id,
      binding_id=case when adse_push_devices.user_id<>excluded.user_id or adse_push_devices.room_id<>excluded.room_id then gen_random_uuid() else adse_push_devices.binding_id end,
      created_at=case when adse_push_devices.user_id<>excluded.user_id or adse_push_devices.room_id<>excluded.room_id then now() else adse_push_devices.created_at end,
      enabled=true,updated_at=now() returning binding_id into binding;
  return jsonb_build_object('bindingId',binding);
end $$;

create or replace function public.adse_unregister_push_token(p_room uuid,p_device uuid)
returns void language plpgsql security definer set search_path=''
as $$ begin
  perform public.adse_notification_require_room(p_room);
  delete from public.adse_push_devices where user_id=auth.uid() and room_id=p_room and device_id=p_device;
end $$;

-- These helpers ignore metadata, not semantic dates such as watchedAt/completedAt.
create or replace function public.adse_notification_canonical(p_value jsonb)
returns jsonb language plpgsql immutable set search_path=''
as $$ declare result jsonb; begin
  if jsonb_typeof(p_value)='object' then
    select coalesce(jsonb_object_agg(key,public.adse_notification_canonical(value)),'{}'::jsonb) into result
      from jsonb_each(p_value) where key not in ('updatedAt','createdAt','lastModifiedAt','version','personalDatesVersion','deleted');
    return result;
  elsif jsonb_typeof(p_value)='array' then
    select coalesce(jsonb_agg(item order by item::text),'[]'::jsonb) into result
      from(select public.adse_notification_canonical(value) item from jsonb_array_elements(p_value)) normalized;
    return result;
  end if;
  return p_value;
end $$;

create or replace function public.adse_notification_fields(p_value jsonb,p_keys text[])
returns jsonb language sql immutable set search_path=''
as $$ select coalesce(jsonb_object_agg(key,public.adse_notification_canonical(value)),'{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(p_value)='object' then p_value else '{}'::jsonb end) where key=any(p_keys) $$;

create or replace function public.adse_notification_collection(p_value jsonb)
returns jsonb language sql immutable set search_path=''
as $$ select coalesce(jsonb_object_agg(value->>'id',value order by value->>'id',public.adse_notification_canonical(value)::text),'{}'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_value)='array' then p_value else '[]'::jsonb end)
  where jsonb_typeof(value)='object' and jsonb_typeof(value->'id')='string' and length(value->>'id') between 1 and 256 $$;

create or replace function public.adse_notification_stamp(p_value jsonb)
returns numeric language sql immutable set search_path=''
as $$ select case when jsonb_typeof(p_value->'updatedAt')='number' and length(p_value->>'updatedAt')<30
  and p_value->>'updatedAt' ~ '^[0-9]+([.][0-9]+)?$' then (p_value->>'updatedAt')::numeric else null end $$;

create or replace function public.adse_emit_notification(p_room uuid,p_source text,p_category text,p_action text,p_actor text,p_count integer default 1,p_entity_id text default null)
returns uuid language plpgsql security definer set search_path=''
as $$ declare v_id uuid; v_subject text; v_tab text; v_title text; begin
  v_subject:=case p_category when 'movies' then 'Film' when 'savings' then 'Kumbara'
    when 'games' then 'Yarışma' when 'places' then 'Gezilecek yer' when 'foods' then 'Lezzet'
    when 'activities' then 'Aktivite' when 'dates' then 'Özel gün' when 'music' then 'Şarkı'
    when 'poetry' then 'Şiir' when 'notes' then 'Aşk notu' when 'profiles' then 'İsimleriniz'
    when 'relationship' then 'Hikâyenizin başlangıcı' when 'moods' then 'Ruh hâli' else 'Dünyanız' end;
  v_tab:=case when p_category in ('movies','savings','games') then p_category
    when p_category in ('places','foods','activities','dates','music','notes') then 'explore' else 'home' end;
  v_title:=case when p_action='summary' then 'Dünyanızda '||least(greatest(p_count,1),9999)::text||' değişiklik var'
    else v_subject||case p_action when 'added' then ' eklendi' when 'deleted' then ' kaldırıldı' else ' güncellendi' end end;
  insert into public.adse_notifications(room_id,source_key,kind,category,action,title,body,actor,target_tab,entity_id)
    values(p_room,p_source,'activity',p_category,p_action,v_title,'İkimizin dünyasındaki yeniliği görmek için ADSE’yi aç.',p_actor,v_tab,
      case when length(p_entity_id) between 1 and 200 then p_entity_id else null end)
    on conflict(room_id,source_key) do nothing returning id into v_id;
  if v_id is not null then insert into public.adse_push_outbox(notification_id,room_id) values(v_id,p_room) on conflict do nothing; end if;
  return v_id;
end $$;

create or replace function public.adse_notification_history_time(p_item jsonb)
returns timestamptz language plpgsql stable set search_path=''
as $$ declare raw text:=p_item->>'createdAt'; result timestamptz; stamp numeric; begin
  if length(raw)<=40 and raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2}))?$' then
    begin
      result:=(case when length(raw)=10 then raw||'T00:00:00Z' else raw end)::timestamptz;
      if result>=timestamptz '0001-01-01 00:00:00+00' and result<=now()+interval '5 minutes' then return result; end if;
    exception when others then null; end;
  end if;
  stamp:=public.adse_notification_stamp(p_item);
  if stamp>0 and stamp<253402300800000 then
    result:=to_timestamp((stamp/1000)::double precision);
    if result<=now()+interval '5 minutes' then return result; end if;
  end if;
  return null;
end $$;

create or replace function public.adse_insert_notification_history(p_room uuid,p_collection text,p_entity text,p_category text,p_action text,p_actor text,p_created timestamptz)
returns void language plpgsql security definer set search_path=''
as $$ declare event_id uuid; subject text; tab text; begin
  if p_created is null or length(p_entity) not between 1 and 200 then return; end if;
  if exists(select 1 from public.adse_notifications where room_id=p_room and kind='activity' and category=p_category and entity_id=p_entity) then return; end if;
  subject:=case p_category when 'movies' then 'Film' when 'savings' then 'Kumbara' when 'games' then 'Yarışma'
    when 'places' then 'Gezilecek yer' when 'foods' then 'Lezzet' when 'activities' then 'Aktivite'
    when 'dates' then 'Özel gün' when 'notes' then 'Aşk notu' when 'music' then 'Şarkı' when 'poetry' then 'Şiir'
    when 'profiles' then 'İsimleriniz' when 'moods' then 'Ruh hâli' else 'Dünyanız' end;
  tab:=case when p_category in ('movies','savings','games') then p_category
    when p_category in ('places','foods','activities','dates','music','notes') then 'explore' else 'home' end;
  insert into public.adse_notifications(room_id,source_key,kind,category,action,title,body,actor,created_at,target_tab,entity_id,historical)
    values(p_room,'history:'||p_collection||':'||encode(extensions.digest(p_entity,'sha256'),'hex'),'activity',p_category,p_action,
      subject||' geçmişinizde','Bu kayıt dünyanızda daha önce bulunuyordu.',p_actor,p_created,tab,p_entity,true)
    on conflict(room_id,source_key) do nothing returning id into event_id;
  if event_id is not null then
    -- Existing records are history, not new/unread alerts, for both current members.
    insert into public.adse_notification_reads(notification_id,user_id)
      select event_id,user_id from public.adse_members where room_id=p_room on conflict do nothing;
  end if;
  -- Deliberately no push outbox insert for a reconstructed historical record.
end $$;

create or replace function public.adse_seed_notification_history(p_room uuid)
returns void language plpgsql security definer set search_path=''
as $$ declare seeded uuid; snapshot jsonb; collection text; item record; category text; actor text; stamp numeric; created timestamptz; begin
  perform public.adse_notification_require_room(p_room);
  insert into public.adse_notification_history_rooms(room_id) values(p_room) on conflict do nothing returning room_id into seeded;
  if seeded is null then return; end if;
  select payload into snapshot from public.adse_states where room_id=p_room for share;
  if snapshot is null then delete from public.adse_notification_history_rooms where room_id=p_room; return; end if;
  foreach collection in array array['movies','savingEntries','savingGoals','challenges','quizRounds','places','foods','activities','specialDates','loveNotes'] loop
    for item in select key,value from jsonb_each(public.adse_notification_collection(snapshot->collection)) loop
      if item.value->'deleted'='true'::jsonb or length(item.key)>200 or item.value->>'addedBy'='sistem' then continue; end if;
      stamp:=public.adse_notification_stamp(item.value);
      -- The old shipped examples and their deterministic retirement share these markers.
      if stamp in (1765500000000,1765500000001) then continue; end if;
      if collection in ('movies','savingGoals','challenges','activities','specialDates') and length(btrim(coalesce(item.value->>'title','')))=0 then continue; end if;
      if collection in ('places','foods') and length(btrim(coalesce(item.value->>'name','')))=0 then continue; end if;
      if collection='quizRounds' and length(btrim(coalesce(item.value->>'question','')))=0 then continue; end if;
      if collection='loveNotes' and length(btrim(coalesce(item.value->>'text','')))=0 then continue; end if;
      if collection='savingEntries' and (jsonb_typeof(item.value->'amount') is distinct from 'number' or item.value->'amount'='0'::jsonb) then continue; end if;
      created:=public.adse_notification_history_time(item.value);
      if created is null then continue; end if;
      category:=case collection when 'movies' then 'movies' when 'savingEntries' then 'savings' when 'savingGoals' then 'savings'
        when 'challenges' then 'games' when 'quizRounds' then 'games' when 'specialDates' then 'dates'
        when 'loveNotes' then case when left(coalesce(item.value->>'text',''),11)='[müzik:v1]'||chr(10) then 'music'
          when left(coalesce(item.value->>'text',''),7)='[şiir]'||chr(10) then 'poetry' else 'notes' end else collection end;
      actor:=case when item.value->>'addedBy' in ('adil','sevgi') then item.value->>'addedBy'
        when item.value->>'author' in ('adil','sevgi') then item.value->>'author' else null end;
      perform public.adse_insert_notification_history(p_room,collection,item.key,category,'added',actor,created);
    end loop;
  end loop;
  foreach collection in array array['monthlyTargets','partnerProfiles','partnerStatuses','reflexRecords'] loop
    for item in select key,value from jsonb_each(case when jsonb_typeof(snapshot->collection)='object' then snapshot->collection else '{}'::jsonb end) loop
      if jsonb_typeof(item.value)<>'object' or public.adse_notification_stamp(item.value) is null or public.adse_notification_stamp(item.value)<=0 or
        public.adse_notification_stamp(item.value) in (1765500000000,1765500000001) then continue; end if;
      if collection<>'monthlyTargets' and item.key not in ('adil','sevgi') then continue; end if;
      if collection='partnerProfiles' and length(btrim(coalesce(item.value->>'name','')))=0 then continue; end if;
      if collection='partnerStatuses' and coalesce(item.value->>'mood','sakin')='sakin' and coalesce(item.value->>'message','')='' then continue; end if;
      if collection='monthlyTargets' and (jsonb_typeof(item.value->'amount') is distinct from 'number' or item.value->'amount'='0'::jsonb) then continue; end if;
      if collection='reflexRecords' and (jsonb_typeof(item.value->'bestMs') is distinct from 'number' or item.value->'bestMs'='0'::jsonb) then continue; end if;
      created:=public.adse_notification_history_time(item.value);
      category:=case collection when 'monthlyTargets' then 'savings' when 'partnerProfiles' then 'profiles' when 'partnerStatuses' then 'moods' else 'games' end;
      actor:=case when collection in ('partnerStatuses','reflexRecords') then item.key else null end;
      perform public.adse_insert_notification_history(p_room,collection,item.key,category,'updated',actor,created);
    end loop;
  end loop;
  -- Scalars without a record creation/update time (e.g. bonus totals) cannot make a truthful old event.
end $$;

create or replace function public.adse_notification_push_title(p_room uuid,p_actor text,p_category text,p_action text,p_kind text)
returns text language plpgsql stable security definer set search_path=''
as $$ declare name text; phrase text; begin
  if p_kind='release' then return 'ADSE için yeni sürüm hazır'; end if;
  select payload #>> array['partnerProfiles',p_actor,'name'] into name from public.adse_states where room_id=p_room;
  name:=btrim(coalesce(name,''));
  if name='' or length(name)>40 or name ~ '[[:cntrl:]]' or position(chr(8232) in name)>0 or position(chr(8233) in name)>0 then
    name:=case p_actor when 'adil' then 'Birinci kişi' when 'sevgi' then 'İkinci kişi' else 'Sevgilin' end;
  end if;
  if p_action='added' then
    phrase:=case p_category when 'movies' then 'yeni bir film ekledi' when 'savings' then 'kumbaraya yeni bir kayıt ekledi'
      when 'games' then 'oyunlara yeni bir kayıt ekledi' when 'places' then 'gezilecek yeni bir yer ekledi'
      when 'foods' then 'yeni bir lezzet ekledi' when 'activities' then 'yeni bir aktivite ekledi'
      when 'dates' then 'yeni bir özel gün ekledi' when 'music' then 'yeni bir şarkı ekledi'
      when 'poetry' then 'yeni bir şiir ekledi' when 'notes' then 'yeni bir aşk notu ekledi' else 'dünyanızı güncelledi' end;
  elsif p_action='deleted' then
    phrase:=case p_category when 'movies' then 'film listesinden bir kayıt kaldırdı' when 'savings' then 'kumbaradan bir kayıt kaldırdı'
      when 'games' then 'oyunlardan bir kayıt kaldırdı' when 'places' then 'gezi listesinden bir yer kaldırdı'
      when 'foods' then 'lezzet listesinden bir kayıt kaldırdı' when 'activities' then 'bir aktiviteyi kaldırdı'
      when 'dates' then 'bir özel günü kaldırdı' when 'music' then 'bir şarkıyı kaldırdı' when 'poetry' then 'bir şiiri kaldırdı'
      when 'notes' then 'bir aşk notunu kaldırdı' else 'dünyanızı güncelledi' end;
  else
    phrase:=case p_category when 'movies' then 'film listesini güncelledi' when 'savings' then 'kumbarayı güncelledi'
      when 'games' then 'yarışmayı güncelledi' when 'places' then 'gezi listesini güncelledi' when 'foods' then 'lezzetleri güncelledi'
      when 'activities' then 'aktiviteleri güncelledi' when 'dates' then 'özel günleri güncelledi' when 'music' then 'müziklerinizi güncelledi'
      when 'poetry' then 'şiir köşesini güncelledi' when 'notes' then 'bir aşk notunu güncelledi' when 'profiles' then 'isimleri güncelledi'
      when 'moods' then 'ruh hâlini güncelledi' when 'relationship' then 'hikâyenizin başlangıcını güncelledi' else 'dünyanızı güncelledi' end;
  end if;
  return left(name||' '||phrase,160);
end $$;

create or replace function public.adse_capture_state_notifications()
returns trigger language plpgsql security definer set search_path=''
as $$
declare
  actor text; collection text; category text; fields text[]; old_items jsonb; new_items jsonb;
  item record; previous jsonb; current_item jsonb; change_action text; changes jsonb:='[]'::jsonb;
  changed integer:=0; relationship_changed boolean; game_bonus jsonb:='{}'::jsonb;
  seat text; expected_bonus integer; delta numeric; event jsonb; source text;
begin
  if auth.uid() is null or auth.role()<>'authenticated' then return new; end if;
  select partner into actor from public.adse_members where user_id=auth.uid() and room_id=new.room_id;
  if actor is null then return new; end if;
  if public.adse_notification_stamp(jsonb_build_object('updatedAt',new.payload->'lastModifiedAt')) <
    public.adse_notification_stamp(jsonb_build_object('updatedAt',old.payload->'lastModifiedAt')) then return new; end if;
  relationship_changed:=coalesce(old.payload->>'relationshipStartDate','') is distinct from coalesce(new.payload->>'relationshipStartDate','');
  foreach collection in array array['movies','savingEntries','savingGoals','challenges','quizRounds','places','foods','activities','specialDates','loveNotes'] loop
    fields:=case collection
      when 'movies' then array['title','mediaType','genre','status','addedBy','note','ratings','watchedAt']
      when 'savingEntries' then array['amount','monthKey','addedBy','note','goalId']
      when 'savingGoals' then array['title','targetAmount','icon','accent']
      when 'challenges' then array['title','description','icon','scores','targetScore','createdBy']
      when 'quizRounds' then array['question','author','secretAnswer','options','guessedAnswer','guessedBy','isCorrect']
      when 'places' then array['name','city','category','visited','addedBy','note']
      when 'foods' then array['name','placeName','category','tried','addedBy','ratings','note']
      when 'activities' then array['title','description','category','completed','completedAt','addedBy']
      when 'specialDates' then array['title','date','omitYear','repeatYearly','icon']
      else array['author','text'] end;
    category:=case collection when 'movies' then 'movies' when 'savingEntries' then 'savings' when 'savingGoals' then 'savings'
      when 'challenges' then 'games' when 'quizRounds' then 'games' when 'specialDates' then 'dates' when 'loveNotes' then 'notes' else collection end;
    old_items:=public.adse_notification_collection(old.payload->collection);
    new_items:=public.adse_notification_collection(new.payload->collection);
    for item in select key,value from jsonb_each(new_items) loop
      current_item:=item.value; previous:=old_items->item.key;
      -- Missing rows never imply deletion; fresh tombstones and stale replays are silent.
      if public.adse_notification_stamp(current_item)<public.adse_notification_stamp(previous) then continue; end if;
      if public.adse_notification_stamp(previous)=1765500000000 and public.adse_notification_stamp(current_item)=1765500000001 then continue; end if;
      if current_item->'deleted'='true'::jsonb then
        if previous is null or previous->'deleted'='true'::jsonb then continue; end if;
        change_action:='deleted';
      elsif previous is null or previous->'deleted'='true'::jsonb then change_action:='added';
      elsif public.adse_notification_fields(previous,fields) is distinct from public.adse_notification_fields(current_item,fields) then change_action:='updated';
      else continue; end if;
      if collection='specialDates' and item.key='milestone-relationship' and relationship_changed and
        current_item->>'date'=new.payload->>'relationshipStartDate' then continue; end if;
      if collection='loveNotes' then
        category:=case when left(coalesce(current_item->>'text',''),11)='[müzik:v1]'||chr(10) then 'music'
          when left(coalesce(current_item->>'text',''),7)='[şiir]'||chr(10) then 'poetry' else 'notes' end;
      end if;
      if collection='quizRounds' and current_item->'isCorrect'='true'::jsonb and current_item->>'guessedBy' in ('adil','sevgi') and
        (previous is null or previous->'isCorrect' is distinct from 'true'::jsonb or previous->'guessedAnswer' is distinct from current_item->'guessedAnswer') then
        seat:=current_item->>'guessedBy';
        game_bonus:=jsonb_set(game_bonus,array[seat],to_jsonb(coalesce((game_bonus->>seat)::integer,0)+5));
      end if;
      changed:=least(changed+1,10000);
      if changed<=8 then changes:=changes||jsonb_build_array(jsonb_build_object('category',category,'action',change_action,'key',collection||':'||item.key,'entityId',case when length(item.key)<=200 then item.key else null end)); end if;
    end loop;
  end loop;
  foreach collection in array array['monthlyTargets','partnerProfiles','partnerStatuses','reflexRecords','bonusPoints'] loop
    old_items:=case when jsonb_typeof(old.payload->collection)='object' then old.payload->collection else '{}'::jsonb end;
    new_items:=case when jsonb_typeof(new.payload->collection)='object' then new.payload->collection else '{}'::jsonb end;
    fields:=case collection when 'monthlyTargets' then array['amount'] when 'partnerProfiles' then array['name']
      when 'partnerStatuses' then array['mood','message'] when 'reflexRecords' then array['bestMs'] else array[]::text[] end;
    category:=case collection when 'monthlyTargets' then 'savings' when 'partnerProfiles' then 'profiles' when 'partnerStatuses' then 'moods' else 'games' end;
    for item in select key,value from jsonb_each(new_items) loop
      if collection<>'monthlyTargets' and item.key not in ('adil','sevgi') then continue; end if;
      current_item:=item.value; previous:=old_items->item.key;
      if public.adse_notification_stamp(previous)=1765500000000 and public.adse_notification_stamp(current_item)=1765500000001 then continue; end if;
      if collection='bonusPoints' then
        if jsonb_typeof(current_item)<>'number' or current_item=coalesce(previous,'0'::jsonb) then continue; end if;
        expected_bonus:=coalesce((game_bonus->>item.key)::integer,0);
        delta:=(current_item::text)::numeric-coalesce(case when jsonb_typeof(previous)='number' then (previous::text)::numeric else 0 end,0);
        if delta=0 or (expected_bonus>0 and delta=expected_bonus) then continue; end if;
      else
        if jsonb_typeof(current_item)<>'object' or public.adse_notification_stamp(current_item)<public.adse_notification_stamp(previous) or
          public.adse_notification_fields(previous,fields)=public.adse_notification_fields(current_item,fields) then continue; end if;
        -- Legacy restore materializes neutral/inferred metadata at stamp zero.
        -- Only a positive edit stamp makes a newly introduced profile/status an action.
        if collection in ('partnerProfiles','partnerStatuses') and jsonb_typeof(previous) is distinct from 'object' and
          coalesce(public.adse_notification_stamp(current_item),0)=0 then continue; end if;
        if collection='reflexRecords' and jsonb_typeof(current_item->'bestMs')='number' and
          (previous is null or (current_item->>'bestMs')::numeric < case when jsonb_typeof(previous->'bestMs')='number' then (previous->>'bestMs')::numeric else null end) then
          game_bonus:=jsonb_set(game_bonus,array[item.key],to_jsonb(coalesce((game_bonus->>item.key)::integer,0)+3));
        end if;
      end if;
      changed:=least(changed+1,10000);
      if changed<=8 then changes:=changes||jsonb_build_array(jsonb_build_object('category',category,'action',case when previous is null then 'added' else 'updated' end,'key',collection||':'||item.key,'entityId',case when length(item.key)<=200 then item.key else null end)); end if;
    end loop;
  end loop;
  if relationship_changed then
    changed:=least(changed+1,10000);
    if changed<=8 then changes:=changes||jsonb_build_array(jsonb_build_object('category','relationship','action','updated','key','relationship')); end if;
  end if;
  if changed>8 then
    perform public.adse_emit_notification(new.room_id,'state:'||new.revision::text||':summary','summary','summary',actor,changed);
  else
    for event in select value from jsonb_array_elements(changes) loop
      source:='state:'||new.revision::text||':'||encode(extensions.digest(event->>'key','sha256'),'hex');
      perform public.adse_emit_notification(new.room_id,source,event->>'category',event->>'action',actor,1,event->>'entityId');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists adse_state_notifications on public.adse_states;
create trigger adse_state_notifications after update of payload on public.adse_states
  for each row when(old.payload is distinct from new.payload) execute function public.adse_capture_state_notifications();

create or replace function public.adse_push_require_service()
returns void language plpgsql stable security definer set search_path=''
as $$ begin if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service access required.' using errcode='42501'; end if; end $$;

create or replace function public.adse_claim_push_jobs(p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare job record; claim uuid; result jsonb:='[]'::jsonb; devices jsonb; begin
  perform public.adse_push_require_service();
  update public.adse_push_outbox set status='failed',claimed_until=null,claim_token=null
    where status='pending' and attempts>=8 and (claimed_until is null or claimed_until<now());
  for job in select o.*,n.kind,n.target_tab from public.adse_push_outbox o join public.adse_notifications n on n.id=o.notification_id
    where o.status='pending' and o.attempts<8 and o.next_attempt_at<=now() and (o.claimed_until is null or o.claimed_until<now())
    order by o.created_at for update of o skip locked limit greatest(1,least(coalesce(p_limit,10),10)) loop
    claim:=gen_random_uuid();
    update public.adse_push_outbox set claim_token=claim,claimed_until=now()+interval '2 minutes',attempts=attempts+1 where id=job.id;
    select coalesce(jsonb_agg(jsonb_build_object('id',id)),'[]'::jsonb) into devices from (
      select d.id from public.adse_push_devices d join public.adse_members m on m.user_id=d.user_id and m.room_id=d.room_id
      where d.room_id=job.room_id and d.enabled and d.created_at<=job.created_at and not exists(
        select 1 from public.adse_push_deliveries sent where sent.notification_id=job.notification_id and sent.device_id=d.id
      ) order by d.id limit 10
    ) recipients;
    result:=result||jsonb_build_array(jsonb_build_object('id',job.id,'claim',claim,'notificationId',job.notification_id,'roomId',job.room_id,'kind',job.kind,'targetTab',job.target_tab,'devices',devices));
  end loop;
  return result;
end $$;

create or replace function public.adse_resolve_push_recipient(p_job uuid,p_claim uuid,p_device uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$ begin
  perform public.adse_push_require_service();
  return(select jsonb_build_object('token',d.token,'userId',d.user_id,'bindingId',d.binding_id,
      'title',public.adse_notification_push_title(o.room_id,n.actor,n.category,n.action,n.kind))
    from public.adse_push_outbox o join public.adse_push_devices d on d.room_id=o.room_id
    join public.adse_notifications n on n.id=o.notification_id
    join public.adse_members m on m.user_id=d.user_id and m.room_id=o.room_id
    where o.id=p_job and o.claim_token=p_claim and o.status='pending' and o.claimed_until>=now() and
      d.id=p_device and d.enabled and d.created_at<=o.created_at and not exists(
        select 1 from public.adse_push_deliveries sent where sent.notification_id=o.notification_id and sent.device_id=d.id));
end $$;

create or replace function public.adse_complete_push_job(p_job uuid,p_claim uuid,p_results jsonb)
returns void language plpgsql security definer set search_path=''
as $$ declare job public.adse_push_outbox%rowtype; item jsonb; device uuid; begin
  perform public.adse_push_require_service();
  if jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>10 then raise exception 'Invalid delivery results.' using errcode='22023'; end if;
  select * into job from public.adse_push_outbox where id=p_job and claim_token=p_claim and status='pending' for update;
  if not found then return; end if;
  for item in select value from jsonb_array_elements(p_results) loop
    if coalesce(item->>'device','') !~ '^[0-9a-f-]{36}$' then continue; end if;
    device:=(item->>'device')::uuid;
    if item->>'status'='sent' then
      insert into public.adse_push_deliveries(notification_id,device_id)
        select job.notification_id,d.id from public.adse_push_devices d where d.id=device and d.room_id=job.room_id on conflict do nothing;
    elsif item->>'status'='invalid' then
      update public.adse_push_devices set enabled=false,updated_at=now() where id=device and room_id=job.room_id and token=item->>'token';
    end if;
  end loop;
  if not exists(select 1 from public.adse_push_devices d join public.adse_members m on m.user_id=d.user_id and m.room_id=d.room_id
    where d.room_id=job.room_id and d.enabled and d.created_at<=job.created_at and not exists(
      select 1 from public.adse_push_deliveries sent where sent.notification_id=job.notification_id and sent.device_id=d.id)) then
    update public.adse_push_outbox set status='complete',claimed_until=null,claim_token=null where id=p_job;
  else
    update public.adse_push_outbox set status=case when attempts>=8 then 'failed' else 'pending' end,
      next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts-1,7)))::integer),
      claimed_until=null,claim_token=null where id=p_job;
  end if;
end $$;

create or replace function public.adse_publish_release(p_version text,p_build_id text,p_built_at timestamptz)
returns integer language plpgsql security definer set search_path=''
as $$ declare total integer; begin
  perform public.adse_push_require_service();
  if p_version is null or p_version !~ '^[0-9]+[.][0-9]+[.][0-9]+([.][0-9]+)?$' or length(p_version)>32 or
    p_build_id is null or p_build_id !~ '^[A-Za-z0-9.-]{1,128}$' or p_built_at is null or p_built_at>now()+interval '5 minutes' then
    raise exception 'Invalid release manifest.' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('adse-notification-release',0));
  if exists(select 1 from public.adse_release_builds where build_id=p_build_id or built_at>=p_built_at) then return 0; end if;
  insert into public.adse_release_builds(build_id,version,built_at) values(p_build_id,p_version,p_built_at);
  with inserted as (
    insert into public.adse_notifications(room_id,source_key,kind,category,action,title,body,actor,version,build_id,target_tab)
      select id,'release:'||p_build_id,'release','release','released','Yeni ADSE sürümü hazır',
        'Yeni sürümü açıp güzel yeniliklere göz atabilirsiniz.',null,p_version,p_build_id,'home' from public.adse_rooms
      on conflict(room_id,source_key) do nothing returning id,room_id
  ) insert into public.adse_push_outbox(notification_id,room_id) select id,room_id from inserted on conflict do nothing;
  get diagnostics total=row_count;
  return total;
end $$;

-- Optional pg_net dispatch hook. Disabled until an administrator supplies a strong secret.
create or replace function public.adse_kick_push()
returns bigint language plpgsql security definer set search_path=''
as $$ declare config public.adse_push_config%rowtype; request_id bigint; begin
  select * into config from public.adse_push_config where singleton and enabled;
  if not found or not exists(select 1 from public.adse_push_outbox where status='pending' and next_attempt_at<=now() and
    (claimed_until is null or claimed_until<now())) or not exists(select 1 from pg_extension where extname='pg_net') then return null; end if;
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 90000)'
      into request_id using config.endpoint,'{"action":"dispatch"}'::jsonb,
      jsonb_build_object('Content-Type','application/json','x-adse-push-secret',config.webhook_secret);
  exception when others then return null; end;
  return request_id;
end $$;
create or replace function public.adse_queue_push_dispatch()
returns trigger language plpgsql security definer set search_path=''
as $$ begin perform public.adse_kick_push(); return null; end $$;
drop trigger if exists adse_push_outbox_dispatch on public.adse_push_outbox;
create trigger adse_push_outbox_dispatch after insert on public.adse_push_outbox for each statement execute function public.adse_queue_push_dispatch();

create or replace function public.adse_configure_push(p_url text,p_secret text,p_enabled boolean default true)
returns void language plpgsql security definer set search_path=''
as $$ begin
  if coalesce(auth.role(),'')<>'service_role' and session_user not in ('postgres','supabase_admin') then raise exception 'Administrator access required.' using errcode='42501'; end if;
  if p_url is null or p_url !~ '^https://[a-z0-9]{20}[.]supabase[.]co/functions/v1/push-dispatch$' or
    p_secret is null or p_secret !~ '^[a-f0-9]{64}$' then raise exception 'Invalid private push configuration.' using errcode='22023'; end if;
  insert into public.adse_push_config(singleton,endpoint,webhook_secret,enabled) values(true,p_url,p_secret,coalesce(p_enabled,false))
    on conflict(singleton) do update set endpoint=excluded.endpoint,webhook_secret=excluded.webhook_secret,enabled=excluded.enabled;
end $$;

revoke all on function public.adse_notification_require_room(uuid),public.adse_notification_canonical(jsonb),
  public.adse_notification_fields(jsonb,text[]),public.adse_notification_collection(jsonb),public.adse_notification_stamp(jsonb),
  public.adse_emit_notification(uuid,text,text,text,text,integer,text),public.adse_capture_state_notifications(),
  public.adse_notification_history_time(jsonb),public.adse_insert_notification_history(uuid,text,text,text,text,text,timestamptz),
  public.adse_seed_notification_history(uuid),public.adse_notification_push_title(uuid,text,text,text,text),
  public.adse_push_require_service(),public.adse_claim_push_jobs(integer),public.adse_resolve_push_recipient(uuid,uuid,uuid),
  public.adse_complete_push_job(uuid,uuid,jsonb),public.adse_publish_release(text,text,timestamptz),
  public.adse_kick_push(),public.adse_queue_push_dispatch(),public.adse_configure_push(text,text,boolean)
  from public,anon,authenticated;
revoke all on function public.adse_list_notifications(uuid,integer),public.adse_mark_notifications_read(uuid,uuid[]),
  public.adse_register_push_token(uuid,text,uuid),public.adse_unregister_push_token(uuid,uuid) from public,anon;
grant execute on function public.adse_list_notifications(uuid,integer),public.adse_mark_notifications_read(uuid,uuid[]),
  public.adse_register_push_token(uuid,text,uuid),public.adse_unregister_push_token(uuid,uuid) to authenticated;
grant execute on function public.adse_claim_push_jobs(integer),public.adse_resolve_push_recipient(uuid,uuid,uuid),
  public.adse_complete_push_job(uuid,uuid,jsonb),public.adse_publish_release(text,text,timestamptz),
  public.adse_kick_push(),public.adse_configure_push(text,text,boolean) to service_role;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(
    select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='adse_notifications'
  ) then alter publication supabase_realtime add table public.adse_notifications; end if;
end $$;
notify pgrst,'reload schema';
commit;
