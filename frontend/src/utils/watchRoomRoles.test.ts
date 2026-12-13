import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createNativeSiteWatchController, type SitePlayback } from "../services/nativeSiteWatchService";

const fixtures: Record<string, string> = {
  "@/hooks/useCloudAccount": "export function useCloudAccount(){return globalThis.fixture.cloud}",
  "@/hooks/useAppStore": "export function useAppStore(){return globalThis.fixture.store}",
  "@/hooks/useWatchTogether": "export function useWatchTogether(){return globalThis.fixture.watch}",
  "@/hooks/useWatchVoice": "export function useWatchVoice(){return globalThis.fixture.voice}",
  "@/services/cloudService": "export async function getRoomVoiceIceServers(){return []}; export const isWatchTransportError=e=>['WATCH_NOT_READY','WATCH_DISCONNECTED','WATCH_SEND_UNCONFIRMED','WATCH_SEND_FAILED'].includes(e?.code)",
  "@/services/watchInviteService": "export const watchInviteScopeKey=s=>JSON.stringify([s.project,s.userId,s.roomId]); export const inviteWatch=(...args)=>globalThis.fixture.invite(...args)",
  "@/services/playerQuietService": "export const usePlayerQuiet=()=>false;export const acquirePlayerQuiet=()=>({setQuiet(){},dispose(){}})",
  "@/components/organisms/SharedVideoPlayer": "import React from 'react';import {WatchPlayerChrome} from '@/components/organisms/SharedVideoPlayer/WatchPlayerChrome';export function SharedVideoPlayer(p){globalThis.fixture.player=p;p.ref.current=globalThis.fixture.media;return React.createElement('div',{'data-player':'shared'},p.chrome?React.createElement(WatchPlayerChrome,{chrome:p.chrome,canControl:p.canControl,connected:p.connected}):null)}",
  "@/components/molecules/BottomSheet": "import React from 'react';export function BottomSheet(p){globalThis.fixture.sheet=p;return React.createElement('div',{role:'dialog'},p.children)}",
  "@/components/atoms/Button": "import React from 'react';export function Button(p){globalThis.fixture.buttons.push(p);return React.createElement('button',{disabled:p.disabled},p.children)}",
  "@/components/atoms/Input": "import React from 'react';export function Input(p){return React.createElement('input',{'aria-label':p.label,value:p.value,readOnly:true})}",
  "@/components/atoms/Surface": "import React from 'react';export function Surface(p){return React.createElement('section',null,p.children)}",
  "@/components/atoms/Squircle": "import React from 'react';export function Squircle(p){return React.createElement(p.as||'div',{'aria-label':p['aria-label'],disabled:p.disabled},p.children)}",
  "@/components/atoms/Icon": "export function Icon(){return null}",
};
const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/WatchTogetherSheet/WatchTogetherSheet.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-dom"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
  plugins: [{ name: "room-role-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, args => fixtures[args.path] ? { path: args.path, namespace: "fixture" } : undefined);
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: fixtures[args.path] }));
  } }],
})).outputFiles[0].text;

const now = 2_000_000;
function harness({ host = false, playing = true, hostPresent = true, kind = "video", peer = true } = {}) {
  const updates: unknown[][] = [], applies: SitePlayback[] = [], volumes: number[] = [], seeks: number[] = [];
  const buttons: any[] = [], ranges: any[] = [], invitations: any[][] = [], timers: Array<() => void> = [];
  const state = { playing, position: 60, rate: 1.25 };
  let closes = 0, hangups = 0;
  const fixture = {
    buttons, player: null as any, sheet: null as any,
    cloud: { config: { url: "https://test.supabase.co" }, user: { id: host ? "user-host" : "user-viewer" }, room: { id: "room-private", partner: host ? "adil" : "sevgi", members: [{ userId: "user-host" }, { userId: "user-viewer" }] }, networkOnline: true, offlineWorld: null },
    invite(...args: any[]): Promise<unknown> { invitations.push(args); return Promise.resolve({ id: "invite-id", expiresAt: now + 600000 }); },
    store: { state: { partnerProfiles: { adil: { name: "Adil" }, sevgi: { name: "Sevgi" } } } },
    watch: {
      scope: "room+current-owner", instanceId: host ? "host-instance" : "viewer-instance", connection: "connected", error: null,
      isHost: host, hostPresent, canShare: host || !hostPresent,
      snapshot: { sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", source: { kind, url: kind === "site" ? "https://www.hdfilmcehennemi.nl/the-thing/" : "https://media.example.invalid/movie.mp4" }, ...state, hostId: "host-instance", hostUserId: "user-host", hostPartner: "adil", controllerId: "host-instance", receivedAt: now, revision: 1, sequence: 1 },
      peers: peer ? [{ userId: host ? "user-viewer" : "user-host", instanceId: host ? "viewer-instance" : "host-instance", partner: host ? "sevgi" : "adil" }] : [],
      async updatePlayback(...args: unknown[]) { updates.push(args); }, async requestSync() {}, async shareSource() {},
    },
    voice: { status: "idle", muted: false, error: null, needsAudioTap: false, remoteAudioRef: { current: null }, hangUp() { hangups++; }, async call() {}, async accept() {}, decline() {}, toggleMute() {}, async resumeAudio() {} },
    media: {
      getCurrentTime: () => state.position, getDuration: () => 7200, isPlaying: () => state.playing,
      setVolume(value: number) { volumes.push(value); }, seek(value: number) { seeks.push(value); state.position = value; },
      async play() { state.playing = true; }, pause() { state.playing = false; },
      apply(next: SitePlayback) { applies.push({ playing: next.playing, position: next.position, rate: next.rate }); Object.assign(state, next); },
    },
  };
  const actualRequire = createRequire(import.meta.url);
  const jsxRuntime = actualRequire("react/jsx-runtime");
  const captureJsx = (name: "jsx" | "jsxs") => (type: unknown, props: any, key: unknown) => {
    if (type === "input" && props["aria-label"]) ranges.push(props);
    return jsxRuntime[name](type, props, key);
  };
  const module = { exports: {} as { WatchTogetherSheet: React.ComponentType<{ onClose: () => void }> } };
  vm.runInNewContext(bundle, {
    module, exports: module.exports, fixture, navigator: { userAgent: "Android ADSEAndroid/2.8" },
    document: { visibilityState: "visible" }, window: { setTimeout: (callback: () => void) => { timers.push(callback); return timers.length; }, clearTimeout() {} },
    Date: class extends Date { static now() { return now; } },
    require: (name: string) => name === "react/jsx-runtime" ? { ...jsxRuntime, jsx: captureJsx("jsx"), jsxs: captureJsx("jsxs") } : actualRequire(name),
  });
  const html = renderToStaticMarkup(React.createElement(module.exports.WatchTogetherSheet, { onClose: () => { closes++; } }));
  return { fixture, html, buttons, ranges, invitations, updates, applies, volumes, seeks, state, flushTimers: () => { while(timers.length) timers.shift()!(); }, closes: () => closes, hangups: () => hangups };
}

describe("watch room host and viewer UI integration", () => {
  it("sends a scoped partner invite without starting playback and ignores double taps while pending", async () => {
    const h = harness({ peer: false });
    let complete: () => void = () => {};
    h.fixture.invite = (...args: any[]) => { h.invitations.push(args); return new Promise(resolve => { complete = () => resolve({}); }); };
    const invite = h.buttons.find(button => button.children === "Birlikte izlemeye davet et");
    assert.equal(invite.disabled, false);
    invite.onClick(); invite.onClick();
    assert.equal(h.invitations.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(h.invitations[0][0])), { project: "https://test.supabase.co", userId: "user-viewer", roomId: "room-private" });
    assert.match(h.invitations[0][1].requestId, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    assert.equal(h.invitations[0][1].sessionId, h.fixture.watch.snapshot.sessionId);
    assert.equal(h.updates.length, 0);
    assert.equal(h.applies.length, 0);
    assert.equal(h.fixture.voice.status, "idle");
    complete(); await Promise.resolve();
    const solo = harness({ peer: false }); solo.fixture.cloud.room.members.splice(1);
    solo.buttons.find(button => button.children === "Birlikte izlemeye davet et").onClick();
    assert.equal(solo.invitations.length, 0);
  });
  it("hides the invitation once both partners have joined", () => {
    for (const host of [true, false]) {
      const { html } = harness({ host });
      assert.match(html, /odada/);
      assert.doesNotMatch(html, /Birlikte izlemeye davet et/);
    }
  });
  it("keeps the active viewer's controls read-only while preserving its local volume", () => {
    const h = harness();
    assert.equal(h.fixture.player.canControl, false);
    assert.ok(!h.buttons.some(button => ["Birlikte başlat", "Duraklat", "Videoyu değiştir"].includes(button.children)));
    assert.ok(!h.html.includes("Başka bir video seç"));
    const timeline = h.ranges.find(range => range["aria-label"] === "Video zamanı");
    assert.equal(timeline.disabled, true);
    assert.ok(h.html.includes('aria-label="Video sesi"'));
    timeline.onChange({ currentTarget: { value: "120" } });
    h.fixture.player.chrome.onVolumeChange(40);
    assert.equal(h.seeks.length, 0, "even an invoked disabled viewer timeline cannot move the room");
    assert.deepEqual(h.volumes, [0.4]);
    assert.equal(h.updates.length, 0);
  });
  it("corrects viewer play, pause, seek and rate changes immediately after ready without broadcasting", () => {
    for (const playing of [true, false]) {
      const h = harness({ playing });
      h.fixture.player.onReady();
      for (const [localPlaying, position, rate] of [[!playing, 60, 1.25], [playing, 180, 1.25], [playing, 60, 2]] as const) {
        h.applies.length = 0;
        h.fixture.player.onPlayback(localPlaying, position, rate);
        assert.deepEqual(h.applies.at(-1), { playing, position: 60, rate: 1.25 });
      }
      assert.equal(h.updates.length, 0);
    }
  });
  it("never pauses the host when a viewer closes its site window or the watch room", () => {
    const h = harness({ kind: "site" });
    h.fixture.player.onReady();
    h.fixture.player.onClosed(80, 1);
    h.fixture.sheet.onClose();
    assert.equal(h.updates.length, 0);
    assert.equal(h.closes(), 1);
    assert.equal(h.hangups(), 1);
  });
  it("lets the host control and pause the room while a missing host leaves the viewer waiting", () => {
    const host = harness({ host: true });
    assert.equal(host.fixture.player.canControl, true);
    assert.ok(host.html.includes('aria-label="Duraklat"'));
    assert.ok(host.html.includes("Başka bir video seç"));
    host.fixture.player.onReady(); host.fixture.player.onClosed(80, 1.5);
    assert.deepEqual(host.updates[0], [false, 80, 1.5]);
    const hostRoom = harness({ host: true }); hostRoom.fixture.sheet.onClose();
    assert.equal(hostRoom.updates[0][0], false);
    const waiting = harness({ hostPresent: false });
    assert.ok(waiting.html.includes("Yönetici odadan ayrıldı"));
    assert.ok(waiting.html.includes("Başka bir video seç"));
    waiting.fixture.player.onReady(); waiting.fixture.player.onPlayback(true, 60, 1.25);
    assert.equal(waiting.applies.at(-1)?.playing, false);
    assert.equal(waiting.updates.length, 0);
  });
  it("publishes cinematic seek and speed intents only for the ready room host", () => {
    const host = harness({ host: true }); host.fixture.player.onReady();
    host.fixture.player.chrome.onRateChange(1.5);
    assert.deepEqual(host.updates[0], [true, 60, 1.5]);
    host.fixture.player.chrome.onSeek(70); host.flushTimers();
    assert.deepEqual(host.seeks, [70]);
    assert.deepEqual(host.updates[1], [true, 70]);
    host.fixture.player.chrome.onRateChange(8);
    assert.equal(host.updates.length, 2);
    const viewer = harness(); viewer.fixture.player.onReady();
    viewer.fixture.player.chrome.onRateChange(1.5); viewer.fixture.player.chrome.onSeek(70); viewer.fixture.player.chrome.onTogglePlayback();
    viewer.flushTimers();
    assert.equal(viewer.updates.length, 0);
    assert.equal(viewer.seeks.length, 0);
  });
  it("does not let a delayed seek resume playback after a pause or player close", () => {
    for (const action of ["pause", "close"]) {
      const host = harness({ host: true });
      host.fixture.player.onReady();
      host.fixture.player.chrome.onSeek(100);
      if (action === "pause") host.fixture.player.chrome.onTogglePlayback();
      else host.fixture.player.onClosed(100, 1.25);
      host.flushTimers();
      assert.equal(host.updates.length, 1);
      assert.deepEqual(host.updates[0].slice(0, 2), [false, 100]);
    }
  });
  it("corrects a site's initial observed Play to the host's paused or playing snapshot after an earlier follow command", () => {
    for (const playing of [false, true]) {
    const h = harness({ playing, kind: "site" }); h.fixture.player.onReady();
    const events = new EventTarget(), documentEvents = new EventTarget();
    const session = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const controller = createNativeSiteWatchController({
      url: h.fixture.watch.snapshot.source.url, isCurrent: () => true,
      onStatus() {}, onState: state => h.fixture.player.onPlayback(state.playing, state.position, state.rate),
      onLocalStart: state => h.fixture.player.onPlayback(state.playing, state.position, state.rate), onClosed() {},
    }, {
      events, documentEvents, visible: () => true, token: () => "a".repeat(32), supported: () => true, newSession: () => session,
      send() {}, now: () => now, setTimer: () => 1, clearTimer() {},
    });
    const fire = (type: string, detail: unknown) => events.dispatchEvent(Object.assign(new Event(type), { detail }));
    controller.open(); fire("adse-site-watch-status", { session, status: "ready", message: "ready" });
    controller.apply({ playing, position: 60, rate: 1.25 });
    fire("adse-site-watch-state", { session, sequence: 1, initial: true, playing: true, position: 0, rate: 1 });
    assert.equal(controller.hasStarted(), true);
    assert.equal(controller.getCurrentTime(), 60);
    assert.deepEqual(h.applies.at(-1), { playing, position: 60, rate: 1.25 });
    assert.equal(h.updates.length, 0);
    controller.dispose();
    }
  });
});
