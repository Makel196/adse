import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const sql = readFileSync(new URL("../../migrations/202612130006_watch_invites.sql", import.meta.url), "utf8");
const ROOM="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", OTHER="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const A="11111111-1111-4111-8111-111111111111", B="22222222-2222-4222-8222-222222222222", OUT="33333333-3333-4333-8333-333333333333", NEW="44444444-4444-4444-8444-444444444444";
const SESSION="55555555-5555-4555-8555-555555555555", INSTALL_A="66666666-6666-4666-8666-666666666666", INSTALL_B="77777777-7777-4777-8777-777777777777";
const source={kind:"video",url:"https://media.example.invalid/private.mp4?signature=PRIVATE_TEST_ONLY#chapter"};
const baseline={version:1,lastModifiedAt:0,partnerProfiles:{adil:{name:"First",updatedAt:0},sevgi:{name:"Second",updatedAt:0}},movies:[],savingEntries:[],savingGoals:[],challenges:[],quizRounds:[],places:[],foods:[],activities:[],loveNotes:[],specialDates:[],monthlyTargets:{},reflexRecords:{},bonusPoints:{adil:0,sevgi:0}};
let request=0;
const requestId=()=>`88888888-8888-4888-8888-${String(++request).padStart(12,"0")}`;

it("keeps migrations 006 and 007 as the exact schema suffix and adds recipient delivery guards without FCM changes",()=>{
  const schema=readFileSync(new URL("../../schema.sql",import.meta.url),"utf8").replace(/\r\n?/g,"\n").trimEnd();
  const safety=readFileSync(new URL("../../migrations/202612270007_account_safety.sql",import.meta.url),"utf8");
  assert.ok(schema.endsWith([sql,safety].map(part=>part.replace(/\r\n?/g,"\n").trim()).join("\n\n")));
  assert.match(sql,/foreign key\(watch_invite_id,room_id,recipient_user_id\)/);
  assert.match(sql,/expires_at>clock_timestamp\(\)/);
  assert.match(sql,/for update/);
  assert.match(sql,/interval '30 seconds'/);
});

it("executes recipient-only watch invites and push delivery in isolated PostgreSQL",{skip:!process.env.ADSE_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(pathToFileURL(process.env.ADSE_PGLITE_MODULE!).href);
  const db=new PGlite();
  const scalar=async(query:string,params:unknown[]=[])=>((await db.query(query,params)).rows[0] as any)?.value;
  const identity=async(user:string,role="authenticated")=>{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[user,role]);await db.exec(`set role ${role}`);};
  const admin=async()=>{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','service_role',false)");};
  const reset=async()=>{
    await admin();await db.exec("truncate public.adse_members cascade; truncate public.adse_notifications cascade; truncate public.adse_release_builds; truncate public.adse_notification_history_rooms;");
    await db.query("insert into public.adse_members(user_id,room_id,partner) values($1,$4,'adil'),($2,$4,'sevgi'),($3,$5,'adil')",[A,B,OUT,ROOM,OTHER]);
    await identity(A);
  };
  const invite=(id=requestId(),session:string|null=SESSION,video:any=source)=>scalar("select public.adse_invite_watch($1,$2,$3,$4::jsonb) as value",[ROOM,id,session,video===null?null:JSON.stringify(video)]);
  const get=(id:string,room=ROOM)=>scalar("select public.adse_get_watch_invite($1,$2) as value",[room,id]);
  const reply=(id:string,accept:boolean)=>scalar("select public.adse_reply_watch_invite($1,$2,$3) as value",[ROOM,id,accept]);
  const list=()=>scalar("select public.adse_list_notifications($1,100) as value",[ROOM]);
  const reject=(work:Promise<unknown>,code="42501")=>assert.rejects(work,(error:any)=>error.code===code);
  const expire=async(id:string)=>{await admin();await db.query("update public.adse_watch_invites set created_at=clock_timestamp()-interval '20 minutes',expires_at=clock_timestamp()-interval '11 minutes' where id=$1",[id]);};
  const devices=async()=>{
    await identity(A);await scalar("select public.adse_register_push_token($1,$2,$3) as value",[ROOM,"fixture_watch_device_token_A_123456",INSTALL_A]);
    await identity(B);await scalar("select public.adse_register_push_token($1,$2,$3) as value",[ROOM,"fixture_watch_device_token_B_123456",INSTALL_B]);
    await admin();const rows=(await db.query("select id,user_id,token from public.adse_push_devices order by user_id")).rows as any[];
    return {a:rows.find(row=>row.user_id===A),b:rows.find(row=>row.user_id===B)};
  };
  const claim=async()=>{await identity("","service_role");return scalar("select public.adse_claim_push_jobs(10) as value");};
  const resolve=(job:any,device:string)=>scalar("select public.adse_resolve_push_recipient($1,$2,$3) as value",[job.id,job.claim,device]);
  const complete=(job:any,results:any[])=>scalar("select public.adse_complete_push_job($1,$2,$3::jsonb) as value",[job.id,job.claim,JSON.stringify(results)]);
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create schema auth;create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
      grant usage on schema auth to anon,authenticated,service_role;
      create table public.adse_rooms(id uuid primary key);
      create table public.adse_members(user_id uuid primary key references auth.users(id),room_id uuid not null references public.adse_rooms(id),partner text not null);
      create table public.adse_states(room_id uuid primary key references public.adse_rooms(id),payload jsonb,revision bigint default 0,updated_at timestamptz default now());
      create function public.adse_is_member(p_room uuid) returns boolean language sql stable security definer as $$select exists(select 1 from public.adse_members where room_id=p_room and user_id=auth.uid())$$;
      create schema extensions;create function extensions.digest(text,text) returns bytea language sql immutable as $$select decode(md5($1),'hex')$$;`);
    await db.query("insert into auth.users(id) values($1),($2),($3),($4)",[A,B,OUT,NEW]);
    await db.query("insert into public.adse_rooms(id) values($1),($2)",[ROOM,OTHER]);
    await db.query("insert into public.adse_states(room_id,payload) values($1,$3::jsonb),($2,$3::jsonb)",[ROOM,OTHER,JSON.stringify(baseline)]);
    await db.exec(readFileSync(new URL("../../migrations/202612120005_notifications.sql",import.meta.url),"utf8"));
    await db.exec(sql);

    await t.test("canonical private sources reject missing/null/wrong fields, credentials and unsupported URLs",async()=>{
      await reset();await admin();
      for(const valid of [source,{kind:"youtube",url:"https://www.youtube.com/watch?v=M7lc1UVf-VE",videoId:"M7lc1UVf-VE"},{kind:"site",url:"https://www.hdfilmcehennemi.nl/the-thing/"},{kind:"video",url:"https://[::1]:8443/a.webm"}])
        assert.deepEqual(await scalar("select public.adse_watch_source($1::jsonb) as value",[JSON.stringify(valid)]),valid);
      for(const invalid of [{},{url:source.url,unknown:true},{kind:"video",unknown:true},{kind:null,url:source.url},{kind:"video",url:null},{kind:"video",url:true},{kind:"youtube",url:"https://www.youtube.com/watch?v=M7lc1UVf-VE",unknown:true},{kind:"youtube",url:"https://www.youtube.com/watch?v=xxxxxxxxxxx",videoId:"M7lc1UVf-VE"},{...source,actor:"sevgi"},
        ...["http://media.example.invalid/a.mp4","https://user:pass@media.example.invalid/a.mp4","https://MEDIA.EXAMPLE.INVALID/a.mp4","https://media.example.invalid:443/a.mp4","https://media.example.invalid/a.html","https://www.hdfilmcehennemi.nl/a.mp4","https://[::::]/a.mp4","https://media.example.invalid/a.mp4\n","https://media.example.invalid/"+"a".repeat(4096)+".mp4"].map(url=>({kind:"video",url})),{kind:"site",url:"https://www.hdfilmcehennemi.nl/the-thing/?token=private"}])
        await reject(scalar("select public.adse_watch_source($1::jsonb) as value",[JSON.stringify(invalid)]),"22023");
      await identity(A);await reject(invite(requestId(),null,source),"22023");await reject(invite(requestId(),SESSION,null),"22023");
      assert.equal(await scalar("select count(*)::int as value from public.adse_watch_invites"),0);
    });

    await t.test("only the other DB member receives the invitation and retries never duplicate or recreate it",async()=>{
      await reset();const key=requestId(), receipt=await invite(key);
      assert.match(receipt.id,/^[a-f0-9-]{36}$/);assert.deepEqual(await invite(key),receipt);
      await reject(invite(key,SESSION,{kind:"video",url:"https://media.example.invalid/other.mp4"}),"22023");
      await reject(invite(),"22023");await reject(get(receipt.id));await reject(reply(receipt.id,true));
      assert.equal((await list()).length,0);
      await identity(B);const inbox=await list();assert.equal(inbox.length,1);assert.equal(inbox[0].category,"watch");assert.equal(inbox[0].action,"invited");assert.equal(inbox[0].actor,"adil");assert.equal(inbox[0].targetTab,"movies");assert.equal(inbox[0].entityId,receipt.id);
      assert.ok(!JSON.stringify(inbox).includes("PRIVATE_TEST_ONLY"));
      const privateInvite=await get(receipt.id);assert.equal(privateInvite.sessionId,SESSION);assert.deepEqual(privateInvite.source,source);
      const accepted=await reply(receipt.id,true);assert.equal(accepted.status,"accepted");assert.equal((await reply(receipt.id,false)).status,"accepted");
      assert.equal((await list())[0].read,true);assert.equal((await scalar("select count(*)::int as value from public.adse_watch_invites")),0,"direct RLS exposes pending invites only");
      await identity(A);assert.deepEqual(await invite(key),receipt);
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_watch_invites"),1);assert.equal(await scalar("select count(*)::int as value from public.adse_notifications"),1);assert.equal(await scalar("select extract(epoch from expires_at-created_at)::int as value from public.adse_watch_invites"),600);
    });

    await t.test("targeted history remains visible only to its recipient after expiry, with independent ordinary reads",async()=>{
      await reset();const receipt=await invite();await admin();
      const ordinary=await scalar("insert into public.adse_notifications(room_id,source_key,kind,category,action,title,body,actor,target_tab) values($1,'ordinary','activity','movies','added','Film eklendi','','adil','movies') returning id as value",[ROOM]);
      const target=await scalar("select id as value from public.adse_notifications where watch_invite_id=$1",[receipt.id]);
      await identity(A);assert.deepEqual((await list()).map((item:any)=>item.id),[ordinary]);
      await db.query("select public.adse_mark_notifications_read($1,$2::uuid[])",[ROOM,[ordinary,target]]);
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_notification_reads where notification_id=$1 and user_id=$2",[target,A]),0);
      await identity(B);assert.ok((await list()).every((item:any)=>!item.read));await db.query("select public.adse_mark_notifications_read($1,$2::uuid[])",[ROOM,[target]]);
      await expire(receipt.id);await identity(B);
      const expired=await get(receipt.id);assert.equal(expired.status,"expired");assert.equal(expired.source,undefined);assert.equal(expired.sessionId,undefined);assert.equal((await reply(receipt.id,true)).status,"expired");
      assert.equal((await list()).length,2);assert.equal((await list()).find((item:any)=>item.id===target).read,true);
      await identity(A);assert.equal((await list()).length,1);
    });

    await t.test("new invitations supersede prior sessions and old request receipts expose effective expiry",async()=>{
      await reset();const key=requestId(), first=await invite(key);await admin();
      await db.query("update public.adse_watch_invites set created_at=clock_timestamp()-interval '31 seconds',expires_at=clock_timestamp()+interval '9 minutes' where id=$1",[first.id]);
      await identity(A);const second=await invite();assert.notEqual(second.id,first.id);
      const retry=await invite(key);assert.equal(retry.id,first.id);assert.ok(Date.parse(retry.expiresAt)<=Date.now()+1000);
      await identity(B);assert.equal((await get(first.id)).status,"expired");assert.equal((await reply(first.id,true)).status,"expired");assert.equal((await get(first.id)).source,undefined);
      assert.equal((await get(second.id)).status,"pending");assert.equal((await list()).length,2);
      const answers=await Promise.all([reply(second.id,true),reply(second.id,false)]);assert.ok(answers.every(answer=>answer.status==="accepted"));
    });

    await t.test("claim/resolve/complete send only to recipient devices and cannot disable or mark the actor's device",async()=>{
      await reset();const device=await devices();await identity(A);const receipt=await invite();const jobs=await claim();assert.equal(jobs.length,1);
      const job=jobs[0];assert.deepEqual(job.devices.map((item:any)=>item.id),[device.b.id]);assert.equal(await resolve(job,device.a.id),null);
      const recipient=await resolve(job,device.b.id);assert.equal(recipient.userId,B);assert.equal(recipient.title,"First birlikte izlemeye davet etti");assert.ok(!JSON.stringify(jobs).includes("PRIVATE_TEST_ONLY"));
      await complete(job,[{device:device.a.id,status:"sent"},{device:device.a.id,status:"invalid",token:device.a.token}]);
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_push_deliveries"),0);assert.equal(await scalar("select enabled as value from public.adse_push_devices where id=$1",[device.a.id]),true);
      await db.query("update public.adse_push_outbox set next_attempt_at=clock_timestamp()-interval '1 second' where notification_id in(select id from public.adse_notifications where watch_invite_id=$1)",[receipt.id]);
      const [fresh]=await claim();await complete(fresh,[{device:device.b.id,status:"sent"}]);await admin();
      assert.equal(await scalar("select count(*)::int as value from public.adse_push_deliveries"),1);assert.equal(await scalar("select status as value from public.adse_push_outbox"),"complete");
    });

    await t.test("an invitation expiring after claim is not resolved or completed as a delivery",async()=>{
      await reset();const device=await devices();await identity(A);const receipt=await invite();const [job]=await claim();
      await expire(receipt.id);await identity("","service_role");assert.equal(await resolve(job,device.b.id),null);
      await complete(job,[{device:device.b.id,status:"sent"},{device:device.b.id,status:"invalid",token:device.b.token}]);
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_push_deliveries"),0);assert.equal(await scalar("select enabled as value from public.adse_push_devices where id=$1",[device.b.id]),true);assert.equal(await scalar("select status as value from public.adse_push_outbox"),"complete");
      assert.equal((await claim()).length,0);
    });

    await t.test("reply cancels a claimed push and membership recovery invalidates old private invite references",async()=>{
      await reset();const device=await devices();await identity(A);const receipt=await invite();const [job]=await claim();
      await identity(B);assert.equal((await reply(receipt.id,false)).status,"declined");await identity("","service_role");assert.equal(await resolve(job,device.b.id),null);await complete(job,[{device:device.b.id,status:"sent"}]);
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_push_deliveries"),0);
      await db.query("delete from public.adse_members where user_id=$1",[B]);await db.query("insert into public.adse_members(user_id,room_id,partner) values($1,$2,'sevgi')",[NEW,ROOM]);
      await identity(B);await reject(get(receipt.id));await identity(NEW);await reject(get(receipt.id));
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_watch_invites"),0);assert.equal(await scalar("select count(*)::int as value from public.adse_notifications where category='watch'"),0);
    });

    await t.test("ordinary NULL-recipient activity/release pushes still reach both members and historical reads remain shared",async()=>{
      await reset();const device=await devices();await admin();
      await db.query("select public.adse_emit_notification($1,'ordinary-activity','movies','added','adil',1,'movie-1')",[ROOM]);
      await db.query("select public.adse_publish_release('2.10.0','fixture-new-release',clock_timestamp())");
      await db.query("select public.adse_insert_notification_history($1,'movies','old-film','movies','added','sevgi',clock_timestamp()-interval '1 year')",[ROOM]);
      const roomJobs=(await claim()).filter((job:any)=>job.roomId===ROOM);assert.equal(roomJobs.length,2);
      for(const job of roomJobs){assert.deepEqual(new Set(job.devices.map((item:any)=>item.id)),new Set([device.a.id,device.b.id]));assert.equal((await resolve(job,device.a.id)).userId,A);assert.equal((await resolve(job,device.b.id)).userId,B);await complete(job,[{device:device.a.id,status:"sent"},{device:device.b.id,status:"sent"}]);}
      await admin();assert.equal(await scalar("select count(*)::int as value from public.adse_push_deliveries"),4);assert.equal(await scalar("select count(*)::int as value from public.adse_notifications where recipient_user_id is not null"),0);
      await identity(A);const first=await list();assert.equal(first.length,3);assert.equal(first.filter((item:any)=>item.historical&&item.read).length,1);const ordinary=first.find((item:any)=>!item.historical&&item.kind==='activity');await db.query("select public.adse_mark_notifications_read($1,$2::uuid[])",[ROOM,[ordinary.id]]);assert.equal((await list()).find((item:any)=>item.id===ordinary.id).read,true);
      await identity(B);assert.equal((await list()).find((item:any)=>item.id===ordinary.id).read,false);assert.equal((await list()).filter((item:any)=>item.historical&&item.read).length,1);
    });

    await t.test("outsiders, anonymous callers, direct DML and malformed notification references are denied",async()=>{
      await reset();const receipt=await invite();await identity(OUT);await reject(get(receipt.id));await reject(get(receipt.id,OTHER));await reject(invite());await reject(list());
      await identity("","anon");await reject(invite());await reject(db.query("select * from public.adse_watch_invites"));
      await identity(B);await reject(scalar("select public.adse_claim_push_jobs(4) as value"));await reject(scalar("select public.adse_watch_source($1::jsonb) as value",[JSON.stringify(source)]));await reject(db.query("delete from public.adse_watch_invites where id=$1",[receipt.id]));
      await admin();const values=[ROOM,B,receipt.id];
      await reject(db.query("insert into public.adse_notifications(room_id,recipient_user_id,watch_invite_id,source_key,kind,category,action,title,body,actor,target_tab,entity_id) values($1,$2,$3,'bad-ref','activity','watch','invited','Invite','','adil','movies',null)",values),"23514");
      await reject(db.query("insert into public.adse_notifications(room_id,recipient_user_id,watch_invite_id,source_key,kind,category,action,title,body,actor,target_tab,entity_id) values($1,$2,$3,'bad-actor','activity','watch','invited','Invite','',null,'movies',($3::uuid)::text)",values),"23514");
      await reject(db.query("update public.adse_notifications set recipient_user_id=$1 where watch_invite_id=$2",[A,receipt.id]),"23503");
    });
  }finally{await db.close();}
});
