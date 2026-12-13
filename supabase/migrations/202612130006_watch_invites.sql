-- Recipient-only, expiring invitations into the private watch room.
-- Source URLs stay in this table and recipient RPCs; neither notification nor FCM payload contains them.
begin;

do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.adse_members'::regclass and conname='adse_members_room_user_unique') then
    alter table public.adse_members add constraint adse_members_room_user_unique unique(room_id,user_id);
  end if;
end $$;

create or replace function public.adse_watch_source(p_source jsonb)
returns jsonb language plpgsql immutable set search_path=''
as $$ declare kind text; url text; video text; authority text; path text; host text; port text; begin
  if p_source is null then return null; end if;
  if jsonb_typeof(p_source)<>'object' or octet_length(p_source::text)>16384 or coalesce(jsonb_typeof(p_source->'kind'),'')<>'string' or coalesce(jsonb_typeof(p_source->'url'),'')<>'string' then
    raise exception 'Geçerli bir izleme bağlantısı gerekli.' using errcode='22023'; end if;
  kind:=p_source->>'kind'; url:=p_source->>'url';
  if length(url) not between 1 and 4096 or url ~ '[[:cntrl:][:space:]]' or url !~ '^https://' then
    raise exception 'İzleme bağlantısı güvenli ve geçerli olmalı.' using errcode='22023'; end if;
  if kind='youtube' then
    video:=p_source->>'videoId';
    if (select count(*) from jsonb_object_keys(p_source))<>3 or coalesce(jsonb_typeof(p_source->'videoId'),'')<>'string' or video !~ '^[A-Za-z0-9_-]{11}$' or url<>'https://www.youtube.com/watch?v='||video then
      raise exception 'Geçerli bir YouTube bağlantısı gerekli.' using errcode='22023'; end if;
    return jsonb_build_object('kind','youtube','url',url,'videoId',video);
  end if;
  if (select count(*) from jsonb_object_keys(p_source))<>2 then raise exception 'İzleme bağlantısı alanları geçersiz.' using errcode='22023'; end if;
  if kind='site' then
    if length(url)>512 or url !~ '^https://www[.]hdfilmcehennemi[.]nl/[a-z0-9]+(-[a-z0-9]+)*/$' or length(substr(url,length('https://www.hdfilmcehennemi.nl')+1))>200 then
      raise exception 'Film sayfasının tam bağlantısı gerekli.' using errcode='22023'; end if;
    return jsonb_build_object('kind','site','url',url);
  end if;
  if kind<>'video' then raise exception 'Bu izleme kaynağı desteklenmiyor.' using errcode='22023'; end if;
  authority:=substring(url from '^https://([^/?#]+)');
  path:=substring(url from '^https://[^/?#]+(/[^?#]*)');
  if authority is null or authority !~ '^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(:[0-9]{1,5})?$' or path is null or path !~* '[.](mp4|webm|ogg|ogv)$' then
    raise exception 'Doğrudan HTTPS video bağlantısı gerekli.' using errcode='22023'; end if;
  host:=case when left(authority,1)='[' then substring(authority from '^(\[[^]]+\])') else split_part(authority,':',1) end;
  port:=substring(authority from ':([0-9]{1,5})$');
  if left(host,1)='[' then
    begin
      if '['||host(substr(host,2,length(host)-2)::inet)||']'<>host then raise exception 'Video adresi standart biçimde olmalı.' using errcode='22023'; end if;
    exception when invalid_text_representation then raise exception 'Video adresi geçersiz.' using errcode='22023'; end;
  end if;
  if port is not null and (port::integer>65535 or port::integer=443 or port<>port::integer::text) or host in ('youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','youtu.be','www.youtu.be','hdfilmcehennemi.nl','www.hdfilmcehennemi.nl') then
    raise exception 'Video bağlantısının standart biçimi gerekli.' using errcode='22023'; end if;
  return jsonb_build_object('kind','video','url',url);
end $$;

create table if not exists public.adse_watch_invites (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.adse_rooms(id) on delete cascade,
  request_id uuid not null,
  actor_user_id uuid not null,
  actor text not null check(actor in ('adil','sevgi')),
  recipient_user_id uuid not null,
  session_id uuid,
  source jsonb,
  status text not null default 'pending' check(status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  unique(room_id,actor_user_id,request_id),
  unique(id,room_id,recipient_user_id),
  foreign key(room_id,actor_user_id) references public.adse_members(room_id,user_id) on delete cascade,
  foreign key(room_id,recipient_user_id) references public.adse_members(room_id,user_id) on delete cascade,
  check(actor_user_id<>recipient_user_id),
  check((session_id is null)=(source is null)),
  check(source is null or source=public.adse_watch_source(source)),
  check(expires_at>created_at and expires_at<=created_at+interval '10 minutes'),
  check((status='pending' and responded_at is null) or (status<>'pending' and responded_at is not null))
);
create index if not exists adse_watch_invites_recipient_pending on public.adse_watch_invites(recipient_user_id,expires_at) where status='pending';
create index if not exists adse_watch_invites_actor_recent on public.adse_watch_invites(room_id,actor_user_id,created_at desc);

alter table public.adse_notifications add column if not exists recipient_user_id uuid;
alter table public.adse_notifications add column if not exists watch_invite_id uuid;
alter table public.adse_notifications drop constraint if exists adse_notifications_action_check;
alter table public.adse_notifications add constraint adse_notifications_action_check check(action in ('added','updated','deleted','summary','released','invited'));
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.adse_notifications'::regclass and conname='adse_notifications_recipient_member') then
    alter table public.adse_notifications add constraint adse_notifications_recipient_member foreign key(room_id,recipient_user_id) references public.adse_members(room_id,user_id) on delete cascade;
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.adse_notifications'::regclass and conname='adse_notifications_watch_invite_ref') then
    alter table public.adse_notifications add constraint adse_notifications_watch_invite_ref foreign key(watch_invite_id,room_id,recipient_user_id) references public.adse_watch_invites(id,room_id,recipient_user_id) on delete cascade;
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.adse_notifications'::regclass and conname='adse_notifications_watch_shape') then
    alter table public.adse_notifications add constraint adse_notifications_watch_shape check(
      (watch_invite_id is null and category<>'watch' and action<>'invited') or
      (watch_invite_id is not null and recipient_user_id is not null and actor is not null and entity_id is not null and category='watch' and action='invited' and kind='activity' and target_tab='movies' and entity_id=watch_invite_id::text)
    );
  end if;
end $$;
create unique index if not exists adse_notifications_watch_once on public.adse_notifications(watch_invite_id) where watch_invite_id is not null;

-- Called by policy wrappers and service-only delivery functions; it exposes no source data.
create or replace function public.adse_notification_delivery_allowed(p_notification uuid,p_user uuid)
returns boolean language sql volatile security definer set search_path=''
as $$ select exists(
  select 1 from public.adse_notifications n join public.adse_members m on m.room_id=n.room_id and m.user_id=p_user
  where n.id=p_notification and (n.recipient_user_id is null or n.recipient_user_id=p_user) and
    (n.watch_invite_id is null or exists(select 1 from public.adse_watch_invites i
      join public.adse_members a on a.room_id=i.room_id and a.user_id=i.actor_user_id
      join public.adse_members r on r.room_id=i.room_id and r.user_id=i.recipient_user_id
      where i.id=n.watch_invite_id and i.room_id=n.room_id and i.recipient_user_id=p_user and i.status='pending' and i.expires_at>clock_timestamp()))
) $$;
create or replace function public.adse_notification_visible(p_notification uuid)
returns boolean language sql volatile security definer set search_path=''
as $$ select auth.uid() is not null and exists(select 1 from public.adse_notifications n
  join public.adse_members m on m.room_id=n.room_id and m.user_id=auth.uid()
  where n.id=p_notification and (n.recipient_user_id is null or n.recipient_user_id=auth.uid())) $$;

alter table public.adse_watch_invites enable row level security;
revoke all on public.adse_watch_invites from public,anon,authenticated;
grant select on public.adse_watch_invites to authenticated;
drop policy if exists adse_watch_invites_recipient_read on public.adse_watch_invites;
create policy adse_watch_invites_recipient_read on public.adse_watch_invites for select to authenticated using(
  recipient_user_id=auth.uid() and public.adse_is_member(room_id) and status='pending' and expires_at>clock_timestamp()
);
drop policy if exists adse_notifications_member_read on public.adse_notifications;
create policy adse_notifications_member_read on public.adse_notifications for select to authenticated using(public.adse_notification_visible(id));
drop policy if exists adse_notification_reads_own on public.adse_notification_reads;
create policy adse_notification_reads_own on public.adse_notification_reads for select to authenticated using(user_id=auth.uid() and public.adse_notification_visible(notification_id));

create or replace function public.adse_retire_watch_invite_push()
returns trigger language plpgsql security definer set search_path=''
as $$ begin
  if new.status<>'pending' then
    update public.adse_push_outbox o set status='complete',claim_token=null,claimed_until=null
      from public.adse_notifications n where n.watch_invite_id=new.id and o.notification_id=n.id and o.status='pending';
  end if;
  return null;
end $$;
drop trigger if exists adse_watch_invite_retire_push on public.adse_watch_invites;
create trigger adse_watch_invite_retire_push after update of status on public.adse_watch_invites for each row when(old.status is distinct from new.status) execute function public.adse_retire_watch_invite_push();

create or replace function public.adse_watch_invite_result(p_invite public.adse_watch_invites)
returns jsonb language sql volatile set search_path=''
as $$ select jsonb_strip_nulls(jsonb_build_object('id',p_invite.id,'actor',p_invite.actor,'expiresAt',p_invite.expires_at,
  'status',case when p_invite.expires_at<=clock_timestamp() then 'expired' else p_invite.status end,
  'sessionId',case when p_invite.expires_at>clock_timestamp() and p_invite.status in ('pending','accepted') then p_invite.session_id end,
  'source',case when p_invite.expires_at>clock_timestamp() and p_invite.status in ('pending','accepted') then p_invite.source end)) $$;

create or replace function public.adse_invite_watch(p_room uuid,p_request uuid,p_session uuid default null,p_source jsonb default null)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare v_user uuid:=auth.uid(); v_actor text; v_recipient uuid; v_source jsonb; v_now timestamptz; existing public.adse_watch_invites%rowtype; created public.adse_watch_invites%rowtype; notification uuid; begin
  perform public.adse_notification_require_room(p_room);
  if p_request is null or (p_session is null)<>(p_source is null) then raise exception 'Geçerli bir izleme daveti gerekli.' using errcode='22023'; end if;
  v_source:=public.adse_watch_source(p_source);
  perform 1 from public.adse_rooms where id=p_room for update;
  v_now:=clock_timestamp();
  select partner into v_actor from public.adse_members where room_id=p_room and user_id=v_user;
  select user_id into v_recipient from public.adse_members where room_id=p_room and user_id<>v_user;
  if v_actor is null or v_recipient is null or (select count(*) from public.adse_members where room_id=p_room)<>2 then raise exception 'Davet için ikiniz de aynı dünyada olmalısınız.' using errcode='42501'; end if;
  select * into existing from public.adse_watch_invites where room_id=p_room and actor_user_id=v_user and request_id=p_request;
  if found then
    if existing.session_id is distinct from p_session or existing.source is distinct from v_source then raise exception 'Bu davet isteği daha önce farklı bir içerikle kullanıldı.' using errcode='22023'; end if;
    return jsonb_build_object('id',existing.id,'expiresAt',case when existing.status='expired' then least(existing.expires_at,existing.responded_at) else existing.expires_at end);
  end if;
  if exists(select 1 from public.adse_watch_invites where room_id=p_room and actor_user_id=v_user and created_at>v_now-interval '30 seconds') then
    raise exception 'Yeni bir izleme daveti için 30 saniye bekle.' using errcode='22023'; end if;
  update public.adse_watch_invites set status='expired',responded_at=v_now where room_id=p_room and status in ('pending','accepted');
  insert into public.adse_watch_invites(room_id,request_id,actor_user_id,actor,recipient_user_id,session_id,source,created_at,expires_at)
    values(p_room,p_request,v_user,v_actor,v_recipient,p_session,v_source,v_now,v_now+interval '10 minutes') returning * into created;
  insert into public.adse_notifications(room_id,source_key,kind,category,action,title,body,actor,target_tab,entity_id,recipient_user_id,watch_invite_id)
    values(p_room,'watch-invite:'||created.id::text,'activity','watch','invited','Birlikte izleme daveti','Sevgilinle izleme odasında buluşmak için ADSE’yi aç.',v_actor,'movies',created.id::text,v_recipient,created.id)
    returning id into notification;
  insert into public.adse_push_outbox(notification_id,room_id) values(notification,p_room);
  return jsonb_build_object('id',created.id,'expiresAt',created.expires_at);
end $$;

create or replace function public.adse_get_watch_invite(p_room uuid,p_invite uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare invitation public.adse_watch_invites%rowtype; begin
  perform public.adse_notification_require_room(p_room);
  perform 1 from public.adse_rooms where id=p_room for update;
  select * into invitation from public.adse_watch_invites where id=p_invite and room_id=p_room and recipient_user_id=auth.uid() for update;
  if not found then raise exception 'Bu izleme davetine erişimin yok.' using errcode='42501'; end if;
  if invitation.status='pending' and invitation.expires_at<=clock_timestamp() then
    update public.adse_watch_invites set status='expired',responded_at=clock_timestamp() where id=invitation.id and status='pending' returning * into invitation;
  end if;
  return public.adse_watch_invite_result(invitation);
end $$;

create or replace function public.adse_reply_watch_invite(p_room uuid,p_invite uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare invitation public.adse_watch_invites%rowtype; v_now timestamptz; begin
  perform public.adse_notification_require_room(p_room);
  if p_accept is null then raise exception 'Davet yanıtı gerekli.' using errcode='22023'; end if;
  perform 1 from public.adse_rooms where id=p_room for update;
  v_now:=clock_timestamp();
  select * into invitation from public.adse_watch_invites where id=p_invite and room_id=p_room and recipient_user_id=auth.uid() for update;
  if not found then raise exception 'Bu izleme davetine erişimin yok.' using errcode='42501'; end if;
  if invitation.status='pending' then
    update public.adse_watch_invites set status=case when expires_at<=v_now then 'expired' when p_accept then 'accepted' else 'declined' end,responded_at=v_now
      where id=invitation.id returning * into invitation;
    insert into public.adse_notification_reads(notification_id,user_id) select id,auth.uid() from public.adse_notifications where watch_invite_id=invitation.id on conflict do nothing;
  end if;
  return public.adse_watch_invite_result(invitation);
end $$;

-- Existing notification/list/delivery function replacements follow below.
create or replace function public.adse_list_notifications(p_room uuid,p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare result jsonb; begin
  perform public.adse_notification_require_room(p_room);
  perform public.adse_seed_notification_history(p_room);
  insert into public.adse_notification_reads(notification_id,user_id)
    select id,auth.uid() from public.adse_notifications where room_id=p_room and historical and public.adse_notification_visible(id) on conflict do nothing;
  select coalesce(jsonb_agg(item order by created_at desc,id desc),'[]'::jsonb) into result from (
    select n.id,n.created_at,jsonb_strip_nulls(jsonb_build_object(
      'id',n.id,'kind',n.kind,'category',n.category,'action',n.action,'title',n.title,'body',n.body,
      'actor',n.actor,'createdAt',n.created_at,'read',r.notification_id is not null,
      'version',n.version,'buildId',n.build_id,'targetTab',n.target_tab,'entityId',n.entity_id,'historical',n.historical
    )) || jsonb_build_object('actor',n.actor) as item
    from public.adse_notifications n left join public.adse_notification_reads r on r.notification_id=n.id and r.user_id=auth.uid()
    where n.room_id=p_room and public.adse_notification_visible(n.id) order by n.created_at desc,n.id desc limit greatest(1,least(coalesce(p_limit,100),100))
  ) recent;
  return result;
end $$;

create or replace function public.adse_mark_notifications_read(p_room uuid,p_ids uuid[])
returns void language plpgsql security definer set search_path=''
as $$ begin
  perform public.adse_notification_require_room(p_room);
  if coalesce(cardinality(p_ids),0)>100 then raise exception 'Bir seferde en fazla 100 bildirim okunabilir.' using errcode='22023'; end if;
  insert into public.adse_notification_reads(notification_id,user_id)
    select n.id,auth.uid() from public.adse_notifications n where n.room_id=p_room and public.adse_notification_visible(n.id) and n.id=any(coalesce(p_ids,'{}'::uuid[]))
    on conflict do nothing;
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
  if p_category='watch' and p_action='invited' then
    phrase:='birlikte izlemeye davet etti';
  elsif p_action='added' then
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

create or replace function public.adse_claim_push_jobs(p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path=''
as $$ declare job record; claim uuid; result jsonb:='[]'::jsonb; devices jsonb; begin
  perform public.adse_push_require_service();
  update public.adse_push_outbox set status='failed',claimed_until=null,claim_token=null
    where status='pending' and attempts>=8 and (claimed_until is null or claimed_until<now());
  update public.adse_push_outbox o set status='complete',claimed_until=null,claim_token=null
    from public.adse_notifications n where n.id=o.notification_id and o.status='pending' and n.watch_invite_id is not null and
      not public.adse_notification_delivery_allowed(n.id,n.recipient_user_id);
  for job in select o.*,n.kind,n.target_tab from public.adse_push_outbox o join public.adse_notifications n on n.id=o.notification_id
    where o.status='pending' and (n.watch_invite_id is null or public.adse_notification_delivery_allowed(n.id,n.recipient_user_id)) and o.attempts<8 and o.next_attempt_at<=now() and (o.claimed_until is null or o.claimed_until<now())
    order by o.created_at for update of o skip locked limit greatest(1,least(coalesce(p_limit,10),10)) loop
    claim:=gen_random_uuid();
    update public.adse_push_outbox set claim_token=claim,claimed_until=now()+interval '2 minutes',attempts=attempts+1 where id=job.id;
    select coalesce(jsonb_agg(jsonb_build_object('id',id)),'[]'::jsonb) into devices from (
      select d.id from public.adse_push_devices d join public.adse_members m on m.user_id=d.user_id and m.room_id=d.room_id
      where d.room_id=job.room_id and public.adse_notification_delivery_allowed(job.notification_id,d.user_id) and d.enabled and d.created_at<=job.created_at and not exists(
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
      d.id=p_device and public.adse_notification_delivery_allowed(n.id,d.user_id) and d.enabled and d.created_at<=o.created_at and not exists(
        select 1 from public.adse_push_deliveries sent where sent.notification_id=o.notification_id and sent.device_id=d.id));
end $$;

create or replace function public.adse_complete_push_job(p_job uuid,p_claim uuid,p_results jsonb)
returns void language plpgsql security definer set search_path=''
as $$ declare job public.adse_push_outbox%rowtype; item jsonb; device uuid; begin
  perform public.adse_push_require_service();
  if p_results is null or jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>10 then raise exception 'Invalid delivery results.' using errcode='22023'; end if;
  select * into job from public.adse_push_outbox where id=p_job and claim_token=p_claim and status='pending' and claimed_until>=clock_timestamp() for update;
  if not found then return; end if;
  if exists(select 1 from public.adse_notifications n where n.id=job.notification_id and n.watch_invite_id is not null and
    not public.adse_notification_delivery_allowed(n.id,n.recipient_user_id)) then
    update public.adse_push_outbox set status='complete',claimed_until=null,claim_token=null where id=p_job; return;
  end if;
  for item in select value from jsonb_array_elements(p_results) loop
    if coalesce(item->>'device','') !~ '^[0-9a-f-]{36}$' then continue; end if;
    device:=(item->>'device')::uuid;
    if item->>'status'='sent' then
      insert into public.adse_push_deliveries(notification_id,device_id)
        select job.notification_id,d.id from public.adse_push_devices d where d.id=device and d.room_id=job.room_id and d.enabled and d.created_at<=job.created_at and public.adse_notification_delivery_allowed(job.notification_id,d.user_id) on conflict do nothing;
    elsif item->>'status'='invalid' then
      update public.adse_push_devices set enabled=false,updated_at=now() where id=device and room_id=job.room_id and enabled and created_at<=job.created_at and public.adse_notification_delivery_allowed(job.notification_id,user_id) and token=item->>'token';
    end if;
  end loop;
  if not exists(select 1 from public.adse_push_devices d join public.adse_members m on m.user_id=d.user_id and m.room_id=d.room_id
    where d.room_id=job.room_id and public.adse_notification_delivery_allowed(job.notification_id,d.user_id) and d.enabled and d.created_at<=job.created_at and not exists(
      select 1 from public.adse_push_deliveries sent where sent.notification_id=job.notification_id and sent.device_id=d.id)) then
    update public.adse_push_outbox set status='complete',claimed_until=null,claim_token=null where id=p_job;
  else
    update public.adse_push_outbox set status=case when attempts>=8 then 'failed' else 'pending' end,
      next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts-1,7)))::integer),
      claimed_until=null,claim_token=null where id=p_job;
  end if;
end $$;

revoke all on function public.adse_watch_source(jsonb),public.adse_notification_delivery_allowed(uuid,uuid),
  public.adse_notification_visible(uuid),public.adse_watch_invite_result(public.adse_watch_invites),
  public.adse_retire_watch_invite_push(),public.adse_invite_watch(uuid,uuid,uuid,jsonb),
  public.adse_get_watch_invite(uuid,uuid),public.adse_reply_watch_invite(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.adse_notification_visible(uuid),public.adse_invite_watch(uuid,uuid,uuid,jsonb),
  public.adse_get_watch_invite(uuid,uuid),public.adse_reply_watch_invite(uuid,uuid,boolean) to authenticated;
grant execute on function public.adse_notification_delivery_allowed(uuid,uuid) to service_role;
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(
    select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='adse_notifications'
  ) then alter publication supabase_realtime add table public.adse_notifications; end if;
end $$;
notify pgrst,'reload schema';
commit;
