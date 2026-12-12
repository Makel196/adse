import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { getSoundDuration, getSoundNotes, type SoundSettings } from "./soundTheme";
import type * as SplashService from "../services/splashSoundService";
import type * as SoundService from "../services/soundService";

const source = buildSync({
  stdin: {
    contents: 'export { startSplashSound } from "./splashSoundService"; export { unlockSounds, playSound, updateSoundSettings } from "./soundService";',
    resolveDir: fileURLToPath(new URL("../services/", import.meta.url)),
    loader: "ts",
  },
  bundle: true, write: false, format: "iife", globalName: "api", platform: "browser",
}).outputFiles[0].text;

class Events {
  readonly listeners = new Map<string, Set<(event: Record<string, unknown>) => void>>();
  addEventListener(type: string, listener: (event: Record<string, unknown>) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: (event: Record<string, unknown>) => void) {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string, fields: Record<string, unknown> = {}) {
    for (const listener of [...this.listeners.get(type) ?? []]) listener({ type, isTrusted: false, ...fields });
  }
}

class Param {
  value = 0;
  cancelScheduledValues() {}
  setTargetAtTime(value: number) { this.value = value; }
  setValueAtTime(value: number) { this.value = value; }
  linearRampToValueAtTime(value: number) { this.value = value; }
  exponentialRampToValueAtTime(value: number) { this.value = value; }
}
class AudioNode {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  type = "";
  onended: (() => void) | null = null;
  connect() {}
  disconnect() {}
  stop() {}
}
class Audio extends Events {
  currentTime = 0;
  destination = new AudioNode();
  gains: AudioNode[] = [];
  starts = 0;
  closed = 0;
  attempts: (() => void)[] = [];
  constructor(public state: string) { super(); }
  createGain() { const gain = new AudioNode(); this.gains.push(gain); return gain; }
  createBiquadFilter() { return new AudioNode(); }
  createOscillator() { return Object.assign(new AudioNode(), { start: () => { this.starts++; } }); }
  resume() { return new Promise<void>((resolve) => { this.attempts.push(resolve); }); }
  finishResume(index: number) { this.state = "running"; this.emit("statechange"); this.attempts[index](); }
  async close() { this.closed++; this.state = "closed"; }
  async suspend() { this.state = "suspended"; this.emit("statechange"); }
}

function setup({ userAgent = "Browser", audioState = "running", token = "", settings = {} as Partial<SoundSettings>, visible = true } = {}) {
  let time = 1000;
  let nextTimer = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const contexts: Audio[] = [];
  const urls: string[] = [];
  const document = Object.assign(new Events(), {
    visibilityState: visible ? "visible" : "hidden",
    documentElement: { dataset: { introToken: token } },
  });
  const stored = new Map([["adse_sound_settings_v1", JSON.stringify({ enabled: true, volume: 0.35, theme: "petal", ...settings })]]);
  const window = Object.assign(new Events(), {
    navigator: { userAgent },
    location: { set href(value: string) { urls.push(value); } },
    localStorage: { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) },
    AudioContext: class extends Audio { constructor() { super(audioState); contexts.push(this); } },
  });
  const scope = vm.createContext({
    window, document, performance: { now: () => time },
    setTimeout: (callback: () => void, delay: number) => { const id = ++nextTimer; timers.set(id, { at: time + delay, callback }); return id; },
    clearTimeout: (id: number) => timers.delete(id),
  });
  vm.runInContext(source, scope);
  return {
    api: scope.api as typeof SplashService & Pick<typeof SoundService, "unlockSounds" | "playSound" | "updateSoundSettings">,
    document, window, contexts, urls,
    advance(milliseconds: number) {
      const until = time + milliseconds;
      for (;;) {
        const entry = [...timers.entries()].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!entry || entry[1].at > until) break;
        time = entry[1].at;
        timers.delete(entry[0]);
        entry[1].callback();
      }
      time = until;
    },
  };
}

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe("splash sound lifecycle", () => {
  it("uses one soft four-note intro under 0.8 seconds in both themes", () => {
    for (const theme of ["petal", "moonlight"] as const) {
      const notes = getSoundNotes("intro", theme);
      assert.equal(notes.length, 4);
      assert.equal(getSoundDuration("intro", theme), 0.7);
      assert.ok(notes.every((note) => note.velocity <= 0.43));
    }
  });

  it("starts an already allowed browser context after a cancellable setup and honors app gain", () => {
    const h = setup();
    const stop = h.api.startSplashSound({ durationMs: 2300 });
    assert.equal(h.contexts.length, 0);
    h.advance(0);
    assert.equal(h.contexts.length, 1);
    assert.equal(h.contexts[0].starts, 8);
    assert.equal(h.contexts[0].gains[0].gain.value, 0.18 * 0.35);
    h.api.updateSoundSettings({ volume: 0.5 });
    assert.equal(h.contexts[0].gains[0].gain.value, 0.09);
    assert.equal(h.api.playSound("tap"), false, "mounting must not unlock button audio");
    stop();
    assert.equal(h.contexts[0].closed, 1);
  });

  it("retries a blocked context only from a real click/touchend while the splash is active", async () => {
    const h = setup({ audioState: "suspended" });
    const stop = h.api.startSplashSound({ durationMs: 2300 });
    h.advance(0);
    const audio = h.contexts[0];
    assert.equal(audio.starts, 0);
    assert.equal(audio.attempts.length, 1);
    h.window.emit("click", { isTrusted: false, button: 0 });
    h.window.emit("click", { isTrusted: true, button: 2 });
    assert.equal(audio.attempts.length, 1);
    h.window.emit("touchend", { isTrusted: true });
    assert.equal(audio.attempts.length, 2);
    audio.finishResume(1);
    await flush();
    assert.equal(audio.starts, 8);
    audio.finishResume(0);
    h.window.emit("click", { isTrusted: true, button: 0 });
    await flush();
    assert.equal(audio.starts, 8);
    stop();
  });

  it("does not consume a native play or create discarded audio during StrictMode setup cleanup", () => {
    for (const userAgent of ["Browser", "Android ADSEAndroid/2.3"]) {
      const h = setup({ userAgent, token: "a".repeat(32) });
      h.api.startSplashSound({ durationMs: 2300 })();
      const stop = h.api.startSplashSound({ durationMs: 2300 });
      h.advance(0);
      assert.equal(h.contexts.length, userAgent === "Browser" ? 1 : 0);
      assert.equal(h.urls.length, userAgent === "Browser" ? 0 : 1);
      stop();
    }
  });

  it("cancels pending resume and nonce events after cleanup or the splash deadline", async () => {
    const h = setup({ audioState: "suspended" });
    const stop = h.api.startSplashSound({ durationMs: 420 });
    h.advance(0);
    stop();
    h.contexts[0].finishResume(0);
    h.window.emit("click", { isTrusted: true });
    await flush();
    assert.equal(h.contexts[0].starts, 0);
    assert.equal(h.contexts[0].closed, 1);
    const native = setup({ userAgent: "ADSEAndroid/2.3" });
    native.api.startSplashSound({ durationMs: 420 });
    native.advance(420);
    native.document.documentElement.dataset.introToken = "b".repeat(32);
    native.window.emit("adse-intro-ready");
    assert.deepEqual(native.urls, []);
    const late = setup({ userAgent: "ADSEAndroid/2.3" });
    late.api.startSplashSound({ durationMs: 420 });
    late.advance(330);
    late.document.documentElement.dataset.introToken = "b".repeat(32);
    late.window.emit("adse-intro-ready");
    assert.deepEqual(late.urls, []);
  });

  it("waits for a valid native nonce, sends one finite command, and stops the same token", () => {
    const h = setup({ userAgent: "Android ADSEAndroid/2.3", settings: { theme: "moonlight" } });
    const stop = h.api.startSplashSound({ durationMs: 2300 });
    h.advance(0);
    assert.deepEqual(h.contexts, []);
    assert.deepEqual(h.urls, []);
    h.document.documentElement.dataset.introToken = "A".repeat(32);
    h.window.emit("adse-intro-ready");
    assert.deepEqual(h.urls, []);
    h.document.documentElement.dataset.introToken = "a".repeat(32);
    h.window.emit("adse-intro-ready");
    h.window.emit("adse-intro-ready");
    assert.deepEqual(h.urls, [`adse://intro?action=play&theme=moonlight&volume=35&token=${"a".repeat(32)}`]);
    stop();
    stop();
    assert.equal(h.urls[1], `adse://intro?action=stop&token=${"a".repeat(32)}`);
    assert.equal(h.urls.length, 2);
  });

  it("retries a replacement native token after a stale readiness event without replaying the same token", () => {
    const h = setup({ userAgent: "ADSEAndroid/2.3", token: "a".repeat(32) });
    const stop = h.api.startSplashSound({ durationMs: 2300 });
    h.advance(0);
    h.document.documentElement.dataset.introToken = "b".repeat(32);
    h.window.emit("adse-intro-ready");
    h.window.emit("adse-intro-ready");
    assert.deepEqual(h.urls, [
      `adse://intro?action=play&theme=petal&volume=35&token=${"a".repeat(32)}`,
      `adse://intro?action=play&theme=petal&volume=35&token=${"b".repeat(32)}`,
    ]);
    stop();
    assert.equal(h.urls[2], `adse://intro?action=stop&token=${"b".repeat(32)}`);
    assert.equal(h.urls.length, 3);
  });

  it("does not stop another native page token and recognizes numeric runtime capabilities", () => {
    for (const runtime of ["2.3", "2.3.1", "2.10", "3.0"]) {
      const h = setup({ userAgent: `ADSEAndroid/${runtime}`, token: "a".repeat(32) });
      const stop = h.api.startSplashSound({ durationMs: 2300 });
      h.advance(0);
      assert.equal(h.urls.length, 1);
      assert.equal(h.contexts.length, 0);
      h.document.documentElement.dataset.introToken = "b".repeat(32);
      stop();
      assert.equal(h.urls.length, 1);
    }
    for (const runtime of ["1.0", "2.1", "2.2", "2.30-beta"]) {
      const h = setup({ userAgent: `ADSEAndroid/${runtime}`, token: "a".repeat(32) });
      const stop = h.api.startSplashSound({ durationMs: 2300 });
      h.advance(0);
      assert.equal(h.contexts.length, 1);
      assert.equal(h.urls.length, 0);
      stop();
    }
  });

  it("stays silent when disabled/zero/hidden and never replays after background or mute", () => {
    for (const options of [{ settings: { enabled: false } }, { settings: { volume: 0 } }, { visible: false }]) {
      const h = setup(options);
      h.api.startSplashSound({ durationMs: 2300 });
      h.advance(0);
      assert.equal(h.contexts.length, 0);
      assert.equal(h.urls.length, 0);
    }
    for (const event of ["pagehide", "adse-app-hidden", "visibilitychange", "mute", "zero"]) {
      const h = setup({ userAgent: "ADSEAndroid/2.3", token: "a".repeat(32) });
      h.api.startSplashSound({ durationMs: 2300 });
      h.advance(0);
      if (event === "visibilitychange") { h.document.visibilityState = "hidden"; h.document.emit(event); }
      else if (event === "mute") h.api.updateSoundSettings({ enabled: false });
      else if (event === "zero") h.api.updateSoundSettings({ volume: 0 });
      else h.window.emit(event);
      assert.equal(h.urls.length, 2);
      assert.ok(h.urls[1].startsWith("adse://intro?action=stop&"));
      h.document.visibilityState = "visible";
      h.api.updateSoundSettings({ enabled: true, volume: 0.35 });
      h.window.emit("adse-intro-ready");
      assert.equal(h.urls.length, 2);
    }
  });

  it("closes only its own context when the intro duration ends, leaving button playback usable", () => {
    const h = setup();
    h.api.unlockSounds();
    assert.equal(h.api.playSound("tap"), true);
    const buttonAudio = h.contexts[0];
    h.api.startSplashSound({ durationMs: 420 });
    h.advance(0);
    const introAudio = h.contexts[1];
    assert.equal(introAudio.starts, 8);
    h.advance(420);
    assert.equal(introAudio.closed, 1);
    assert.equal(buttonAudio.closed, 0);
    assert.equal(h.api.playSound("heart"), true);
    assert.equal(buttonAudio.starts, 8);
  });
});
