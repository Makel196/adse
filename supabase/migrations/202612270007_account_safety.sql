-- Account deletion, blocking and reports. Safe to run more than once; existing worlds are not changed.
-- New data lives in its own tables, never in the shared JSON document.
begin;

-- A creator can leave without taking the partner's world along.
alter table public.adse_rooms alter column created_by drop not null;
alter table public.adse_rooms drop constraint if exists adse_rooms_created_by_fkey;
alter table public.adse_rooms add constraint adse_rooms_created_by_fkey
  foreign key(created_by) references auth.users(id) on delete set null;

create table if not exists public.adse_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users(id) on delete set null,
  reported uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('harassment','threat','sexual','self_harm','minor','spam','other')),
  details text not null default '' check (length(details) <= 1000),
  -- Copied by the server from the reported world, so a report cannot quote invented content.
  content text check (length(content) <= 4000),
  status text not null default 'open' check (status in ('open','reviewing','closed')),
  created_at timestamptz not null default now()
);
create index if not exists adse_reports_open_idx on public.adse_reports(status, created_at);
create index if not exists adse_reports_reporter_idx on public.adse_reports(reporter, created_at);

alter table public.adse_reports enable row level security;
revoke all on public.adse_reports from public, anon, authenticated;

/* A removed member's words and health data must also disappear from the partner's phone.
   Phones merge by timestamp, so every removal is a newer record rather than a missing one.
   Shared lists (films, savings, places, plans) stay with the remaining partner. */
create or replace function public.adse_forget_seat(p_payload jsonb, p_seat text)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  v jsonb := p_payload;
  t bigint := greatest(floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    coalesce((p_payload->>'lastModifiedAt')::numeric, 0)::bigint + 1);
  c text;
begin
  if jsonb_typeof(v->'partnerProfiles'->p_seat) = 'object' then
    -- A blank name would be refused by the phones' merge rule.
    v := jsonb_set(v, array['partnerProfiles', p_seat], jsonb_build_object('name', 'Eski partner', 'updatedAt', t));
  end if;
  if jsonb_typeof(v->'partnerStatuses') = 'object' then
    v := jsonb_set(v, array['partnerStatuses', p_seat], jsonb_build_object('mood', 'sakin', 'message', '', 'updatedAt', t));
  end if;
  if jsonb_typeof(v->'loveNotes') = 'array' then
    v := jsonb_set(v, '{loveNotes}', (select coalesce(jsonb_agg(case
      when n->>'author' = p_seat then jsonb_build_object('id', n->'id', 'author', p_seat, 'text', '-',
        'createdAt', n->'createdAt', 'deleted', true, 'writtenAt', s.at, 'updatedAt', s.at)
      when n->'reactions'->p_seat is not null then n || jsonb_build_object('updatedAt', s.at,
        'writtenAt', coalesce(n->'writtenAt', n->'updatedAt'),
        'reactions', (n->'reactions') || jsonb_build_object(p_seat, jsonb_build_object('at', s.at)))
      else n end order by o), '[]'::jsonb)
      from jsonb_array_elements(v->'loveNotes') with ordinality x(n, o)
      cross join lateral (select greatest(t, coalesce((n->>'updatedAt')::numeric, 0)::bigint + 1) as at) s));
  end if;
  foreach c in array array['movies', 'foods'] loop
    if jsonb_typeof(v->c) = 'array' then
      v := jsonb_set(v, array[c], (select coalesce(jsonb_agg(case when n->'ratings' ? p_seat
        then n || jsonb_build_object('ratings', (n->'ratings') - p_seat,
          'updatedAt', greatest(t, coalesce((n->>'updatedAt')::numeric, 0)::bigint + 1))
        else n end order by o), '[]'::jsonb) from jsonb_array_elements(v->c) with ordinality x(n, o)));
    end if;
  end loop;
  -- Quiz rounds have no deletion mark, so their personal question and answer are replaced.
  if jsonb_typeof(v->'quizRounds') = 'array' then
    v := jsonb_set(v, '{quizRounds}', (select coalesce(jsonb_agg(case when n->>'author' = p_seat
      then n || jsonb_build_object('question', 'Silinen soru', 'secretAnswer', '-', 'options', jsonb_build_array('-', '—'),
        'guessedAnswer', '-', 'updatedAt', greatest(t, coalesce((n->>'updatedAt')::numeric, 0)::bigint + 1))
      else n end order by o), '[]'::jsonb) from jsonb_array_elements(v->'quizRounds') with ordinality x(n, o)));
  end if;
  -- An entry without a total is the app's own mark for withdrawn steps.
  if jsonb_typeof(v->'challenges') = 'array' then
    v := jsonb_set(v, '{challenges}', (select coalesce(jsonb_agg(case when n->'stepRace'->'entries' ? p_seat
      then jsonb_set(n, array['stepRace', 'entries', p_seat], jsonb_build_object('measuredAt', greatest(t,
        coalesce((n->'stepRace'->'entries'->p_seat->>'measuredAt')::numeric, 0)::bigint + 1)))
      else n end order by o), '[]'::jsonb) from jsonb_array_elements(v->'challenges') with ordinality x(n, o)));
  end if;
  return v || jsonb_build_object('lastModifiedAt', t);
end;
$$;

/* Ends one membership. The caller already holds the room lock. */
create or replace function public.adse_leave_room(p_user uuid, p_room uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_seat text;
begin
  select partner into v_seat from public.adse_members where user_id = p_user and room_id = p_room;
  if v_seat is null then return; end if;
  -- Cascades to this member's presence, push devices and watch invitations.
  delete from public.adse_members where user_id = p_user and room_id = p_room;
  delete from public.adse_device_recovery where room_id = p_room and partner = v_seat and used_at is null;
  if exists(select 1 from public.adse_members where room_id = p_room) then
    -- Without a membership this write creates no notification about each removed note.
    update public.adse_states set payload = public.adse_forget_seat(payload, v_seat),
      revision = revision + 1, updated_at = now() where room_id = p_room;
    delete from public.adse_notifications where room_id = p_room and actor = v_seat;
  else
    delete from public.adse_rooms where id = p_room;
  end if;
end;
$$;

create or replace function public.adse_erase_user(p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_room uuid; v_ids uuid[];
begin
  select room_id into v_room from public.adse_members where user_id = p_user;
  -- Moving to a new phone leaves an empty identity behind; it belongs to the same person.
  -- Collected first, because an emptied world takes these links with it.
  with recursive mine(id) as (
    select p_user union
    select r.user_id from public.adse_device_recovery r join mine on r.redeemed_by = mine.id
  ) select array_agg(mine.id) into v_ids from mine
    where mine.id = p_user or not exists(select 1 from public.adse_members m where m.user_id = mine.id);
  if v_room is not null then
    perform 1 from public.adse_rooms where id = v_room for update;
    perform public.adse_leave_room(p_user, v_room);
  end if;
  delete from auth.users where id = any(v_ids);
end;
$$;

/* p_room is the world the person saw while confirming; null when they have none. */
create or replace function public.adse_delete_account(p_room uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Önce hesabına giriş yap.' using errcode = '42501'; end if;
  if (select room_id from public.adse_members where user_id = v_user) is distinct from p_room then
    raise exception 'Dünyan bu sırada değişti. Uygulamayı yenileyip tekrar dene.' using errcode = '22023';
  end if;
  perform public.adse_erase_user(v_user);
end;
$$;

/* For the public deletion page: the one-use sign-in key proves ownership without the app. */
create or replace function public.adse_delete_with_key(p_key text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_room uuid; v_hash text;
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023';
  end if;
  v_hash := encode(extensions.digest(p_key, 'sha256'), 'hex');
  select room_id into v_room from public.adse_device_recovery where token_hash = v_hash and used_at is null;
  perform 1 from public.adse_rooms where id = v_room for update;
  select r.user_id into v_user from public.adse_device_recovery r
    join public.adse_members m on m.user_id = r.user_id and m.room_id = r.room_id
    where r.token_hash = v_hash and r.used_at is null;
  if v_user is null then
    raise exception 'Giriş anahtarı geçersiz veya daha önce kullanılmış.' using errcode = '22023';
  end if;
  perform public.adse_erase_user(v_user);
end;
$$;

/* Both keep the shared lists. The caller moves to a new world, so the blocked person's
   already open live channel can no longer reach them. Only a new invitation from the caller
   could connect the two again. */
create or replace function public.adse_block_partner(p_room uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid(); v_seat text; v_joined timestamptz; v_new uuid; v_payload jsonb;
begin
  if not public.adse_is_member(p_room) then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  perform 1 from public.adse_rooms where id = p_room for update;
  select partner, joined_at into v_seat, v_joined from public.adse_members where user_id = v_user and room_id = p_room;
  if v_seat is null or not exists(select 1 from public.adse_members where room_id = p_room and user_id <> v_user) then
    raise exception 'Dünyanda engellenecek biri yok.' using errcode = '22023';
  end if;
  select payload into v_payload from public.adse_states where room_id = p_room;
  perform public.adse_leave_room(v_user, p_room);
  insert into public.adse_rooms(created_by) values(v_user) returning id into v_new;
  insert into public.adse_members(user_id, room_id, partner, joined_at) values(v_user, v_new, v_seat, v_joined);
  insert into public.adse_states(room_id, payload) values(v_new, v_payload);
  return public.adse_my_room();
end;
$$;

create or replace function public.adse_report_partner(p_room uuid, p_reason text, p_details text default '', p_note text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := auth.uid(); v_other uuid; v_seat text; v_content text; v_id uuid;
begin
  if not public.adse_is_member(p_room) then raise exception 'Bu ortak alana erişimin yok.' using errcode = '42501'; end if;
  -- Serializes one person's reports, so parallel requests cannot pass the limit.
  perform 1 from public.adse_members where user_id = v_user for update;
  select user_id, partner into v_other, v_seat from public.adse_members where room_id = p_room and user_id <> v_user;
  if v_other is null then raise exception 'Dünyanda şikâyet edilecek biri yok.' using errcode = '22023'; end if;
  if (select count(*) from public.adse_reports where reporter = v_user and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Bugün çok sayıda şikâyet gönderdin. Yarın yeniden deneyebilirsin.' using errcode = '22023';
  end if;
  if p_note is not null then
    select left(n->>'text', 4000) into v_content from public.adse_states s, jsonb_array_elements(s.payload->'loveNotes') n
      where s.room_id = p_room and n->>'id' = p_note and n->>'author' = v_seat and coalesce(n->>'deleted', 'false') <> 'true' limit 1;
    if v_content is null then raise exception 'Seçtiğin içerik artık dünyanda değil.' using errcode = '22023'; end if;
  end if;
  -- Closed cases are kept for at most a year, as the privacy page says.
  delete from public.adse_reports where created_at < now() - interval '1 year';
  insert into public.adse_reports(reporter, reported, reason, details, content)
    values(v_user, v_other, p_reason, left(btrim(coalesce(p_details, '')), 1000), v_content) returning id into v_id;
  return v_id;
end;
$$;

/* An account removed from the dashboard must not leave an unreachable world behind.
   Deferred: moving to a new phone removes and adds a member in one transaction. */
create or replace function public.adse_drop_empty_room()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  delete from public.adse_rooms r where r.id = old.room_id
    and not exists(select 1 from public.adse_members m where m.room_id = r.id);
  return null;
end $$;
drop trigger if exists adse_members_empty_room on public.adse_members;
create constraint trigger adse_members_empty_room after delete on public.adse_members
  deferrable initially deferred for each row execute function public.adse_drop_empty_room();

revoke all on function public.adse_forget_seat(jsonb,text), public.adse_leave_room(uuid,uuid), public.adse_erase_user(uuid),
  public.adse_drop_empty_room(),
  public.adse_delete_account(uuid), public.adse_delete_with_key(text), public.adse_block_partner(uuid),
  public.adse_report_partner(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.adse_delete_account(uuid), public.adse_block_partner(uuid),
  public.adse_report_partner(uuid,text,text,text) to authenticated;
grant execute on function public.adse_delete_with_key(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
