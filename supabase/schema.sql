-- ADSE (Adil & Sevgi) Opsiyonel Supabase Senkronizasyon Semasi
-- Supabase SQL Editor icinde tek sefer calistirabilirsiniz.

create table if not exists public.couple_rooms (
  room_code text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.couple_rooms enable row level security;

drop policy if exists "couple_rooms_read" on public.couple_rooms;
create policy "couple_rooms_read"
  on public.couple_rooms
  for select
  to anon, authenticated
  using (true);

drop policy if exists "couple_rooms_write" on public.couple_rooms;
create policy "couple_rooms_write"
  on public.couple_rooms
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "couple_rooms_update" on public.couple_rooms;
create policy "couple_rooms_update"
  on public.couple_rooms
  for update
  to anon, authenticated
  using (true)
  with check (true);
