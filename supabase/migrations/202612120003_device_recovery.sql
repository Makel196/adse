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
