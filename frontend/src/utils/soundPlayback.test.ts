import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import type { SoundSettings } from "./soundTheme";
import type * as SoundService from "../services/soundService";

const source = buildSync({
  entryPoints: [fileURLToPath(new URL("../services/soundService.ts", import.meta.url))],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "sound",
  platform: "browser",
}).outputFiles[0].text;

class AudioParamStub {
  value = 0;
  cancelScheduledValues() {}
  setTargetAtTime(value: number) { this.value = value; }
  setValueAtTime(value: number) { this.value = value; }
  linearRampToValueAtTime(value: number) { this.value = value; }
  exponentialRampToValueAtTime(value: number) { this.value = value; }
}

class NodeStub {
  gain = new AudioParamStub();
  frequency = new AudioParamStub();
  Q = new AudioParamStub();
  type = "";
  onended: (() => void) | null = null;
  connect() {}
  disconnect() {}
  stop() {}
}

class AudioContextStub extends EventTarget {
  state = "suspended";
  currentTime = 0;
  destination = new NodeStub();
  starts = 0;
  attempts: { resolve: () => void; reject: (error: Error) => void }[] = [];
  createGain() { return new NodeStub(); }
  createBiquadFilter() { return new NodeStub(); }
  createOscillator() {
    return Object.assign(new NodeStub(), { start: () => { this.starts++; } });
  }
  resume() {
    return new Promise<void>((resolve, reject) => { this.attempts.push({ resolve, reject }); });
  }
  async suspend() { this.change("suspended"); }
  change(state: string) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
  finish(index: number) {
    this.change("running");
    this.attempts[index].resolve();
  }
}

function setup(initial: Partial<SoundSettings> = {}) {
  const contexts: AudioContextStub[] = [];
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const stored = new Map([["adse_sound_settings_v1", JSON.stringify({ enabled: true, volume: 0.35, theme: "petal", ...initial })]]);
  const window = Object.assign(new EventTarget(), {
    AudioContext: class extends AudioContextStub {
      constructor() { super(); contexts.push(this); }
    },
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    },
  });
  let time = 1000;
  let timer = 0;
  const scope = vm.createContext({
    window,
    document,
    performance: { now: () => time },
    setTimeout: () => ++timer,
    clearTimeout() {},
  });
  vm.runInContext(source, scope);
  return {
    sound: scope.sound as typeof SoundService,
    contexts,
    advance: (milliseconds: number) => { time += milliseconds; },
    visibility: (state: string) => {
      document.visibilityState = state;
      document.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("mobile sound playback lifecycle", () => {
  it("retries a blocked resume and plays the highest-priority queued cue", async () => {
    const { sound, contexts } = setup();
    sound.unlockSounds();
    const audio = contexts[0];
    assert.equal(sound.playSound("tap"), true);
    assert.equal(audio.starts, 0);
    sound.unlockSounds();
    assert.equal(audio.attempts.length, 2);
    assert.equal(sound.playSound("heart"), true);
    sound.playSound("tap");
    audio.finish(1);
    await settle();
    assert.equal(audio.starts, 6);
  });

  for (const outcome of ["resolve", "reject"] as const) {
    it(`an old resume ${outcome} cannot clear a newer attempt or its cue`, async () => {
      const { sound, contexts } = setup();
      sound.unlockSounds();
      sound.unlockSounds();
      const audio = contexts[0];
      sound.playSound("heart");
      if (outcome === "resolve") audio.attempts[0].resolve();
      else audio.attempts[0].reject(new Error("stale interruption"));
      await settle();
      assert.equal(audio.starts, 0);
      // A stale finally must not drop the new attempt's pending ownership.
      assert.equal(sound.playSound("tap"), true);
      audio.finish(1);
      await settle();
      assert.equal(audio.starts, 6);
    });
  }

  it("cancels background cues and recovers on a fresh gesture after returning", async () => {
    const { sound, contexts, visibility } = setup();
    sound.unlockSounds();
    const audio = contexts[0];
    sound.playSound("heart");
    visibility("hidden");
    audio.finish(0);
    await settle();
    assert.equal(audio.starts, 0);
    assert.equal(sound.playSound("tap"), false);
    audio.change("suspended");
    visibility("visible");
    sound.unlockSounds();
    assert.equal(audio.attempts.length, 2);
    sound.playSound("tap");
    audio.finish(1);
    await settle();
    assert.equal(audio.starts, 2);
  });

  it("recreates a closed context without allowing its old resume to affect playback", async () => {
    const { sound, contexts } = setup();
    sound.unlockSounds();
    const old = contexts[0];
    sound.playSound("heart");
    old.change("closed");
    sound.unlockSounds();
    assert.equal(contexts.length, 2);
    const audio = contexts[1];
    sound.playSound("tap");
    old.attempts[0].reject(new Error("old context closed"));
    await settle();
    assert.equal(sound.playSound("tap"), true);
    audio.finish(0);
    await settle();
    assert.equal(old.starts, 0);
    assert.equal(audio.starts, 2);
  });

  it("does not replay a stale queued cue after a slow resume", async () => {
    const { sound, contexts, advance } = setup();
    sound.unlockSounds();
    sound.playSound("heart");
    advance(501);
    contexts[0].finish(0);
    await settle();
    assert.equal(contexts[0].starts, 0);
    assert.equal(sound.playSound("tap"), true);
    assert.equal(contexts[0].starts, 2);
  });

  it("replaces an expired high-priority cue with a fresh tap on resume retry", async () => {
    const { sound, contexts, advance } = setup();
    sound.unlockSounds();
    sound.playSound("heart");
    advance(501);
    sound.unlockSounds();
    assert.equal(contexts[0].attempts.length, 2);
    assert.equal(sound.playSound("tap"), true);
    contexts[0].finish(1);
    await settle();
    assert.equal(contexts[0].starts, 2);
  });

  it("keeps disabled, zero-volume and hidden preferences silent", async () => {
    for (const settings of [{ enabled: false }, { volume: 0 }]) {
      const { sound, contexts } = setup(settings);
      sound.unlockSounds();
      assert.equal(contexts.length, 0);
      assert.equal(sound.playSound("tap"), false);
    }
    const { sound, contexts, visibility } = setup();
    visibility("hidden");
    sound.unlockSounds();
    assert.equal(contexts.length, 0);
    visibility("visible");
    sound.unlockSounds();
    sound.playSound("heart");
    sound.updateSoundSettings({ enabled: false });
    contexts[0].finish(0);
    await settle();
    assert.equal(contexts[0].starts, 0);
    assert.equal(sound.playSound("tap"), false);
  });
});
