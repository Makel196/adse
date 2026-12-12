import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Icon } from "../components/atoms/Icon/Icon";
import { ICON_NAMES } from "../components/atoms/Icon/Icon.types";
import { createIconMotionManager, type IconMotionEnvironment } from "../services/iconMotion";

class NodeFixture {
  dataset: Record<string, string> = {};
  classes = new Set<string>();
  parent: NodeFixture | null = null;
  interactive = false;
  reads = 0;
  classList = {
    add: (name: string) => { this.classes.add(name); },
    remove: (name: string) => { this.classes.delete(name); },
    toggle: (name: string, enabled: boolean) => { if (enabled) this.classes.add(name); else this.classes.delete(name); },
  };
  get offsetWidth() { this.reads += 1; return 24; }
  closest() { return this.interactive ? this : this.parent?.closest() ?? null; }
  contains(child: NodeFixture): boolean { return child === this || Boolean(child.parent && this.contains(child.parent)); }
  get element() { return this as unknown as HTMLElement; }
  get playing() { return this.classes.has("adse-icon-play"); }
}

function harness({ observer = true, reduced = false } = {}) {
  let now = 1000;
  let nextId = 0;
  const frames = new Map<number, () => void>();
  const timers = new Map<number, { at: number; callback: () => void }>();
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const preferenceListeners = new Set<() => void>();
  const observed = new Set<Element>();
  let notify: ((entries: Pick<IntersectionObserverEntry, "target" | "isIntersecting" | "intersectionRatio">[]) => void) | null = null;
  let observersCreated = 0;
  let disconnects = 0;
  const doc = {
    visibilityState: "visible",
    addEventListener(type: string, listener: (event: Event) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type: string, listener: (event: Event) => void) { listeners.get(type)?.delete(listener); },
  };
  const preference = {
    matches: reduced,
    addEventListener: (_type: string, listener: () => void) => { preferenceListeners.add(listener); },
    removeEventListener: (_type: string, listener: () => void) => { preferenceListeners.delete(listener); },
  };
  const environment: IconMotionEnvironment = {
    document: doc as unknown as IconMotionEnvironment["document"],
    reducedMotion: preference as unknown as MediaQueryList,
    observe: observer ? (callback) => {
      observersCreated += 1;
      notify = callback;
      return {
        observe: (element) => { observed.add(element); },
        unobserve: (element) => { observed.delete(element); },
        disconnect: () => { observed.clear(); disconnects += 1; },
      };
    } : undefined,
    requestFrame: (callback) => { const id = ++nextId; frames.set(id, callback); return id; },
    cancelFrame: (id) => { frames.delete(id); },
    setTimer: (callback, delay) => { const id = ++nextId; timers.set(id, { at: now + delay, callback }); return id; },
    clearTimer: (id) => { timers.delete(id); },
    now: () => now,
  };
  const emit = (type: string, event = {} as Event) => { for (const listener of listeners.get(type) ?? []) listener(event); };
  return {
    manager: createIconMotionManager(environment), frames, timers, observed, listeners, preferenceListeners,
    get observersCreated() { return observersCreated; },
    get disconnects() { return disconnects; },
    visible(node: NodeFixture, visible = true) {
      notify?.([{ target: node.element, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]);
    },
    click(target: NodeFixture, detail = 1) { emit("click", { target, detail } as unknown as Event); },
    hidden(hidden: boolean) { doc.visibilityState = hidden ? "hidden" : "visible"; emit("visibilitychange"); },
    reduce(value: boolean) { preference.matches = value; for (const listener of preferenceListeners) listener(); },
    flushFrames() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach((callback) => callback()); },
    advance(milliseconds: number) {
      const until = now + milliseconds;
      for (;;) {
        const pending = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!pending || pending[1].at > until) break;
        now = pending[1].at;
        timers.delete(pending[0]);
        pending[1].callback();
      }
      now = until;
    },
  };
}

test("auto waits for first visibility, finishes, and replays only its activated control", () => {
  const h = harness();
  const button = new NodeFixture(); button.interactive = true;
  const first = new NodeFixture(); first.parent = button;
  const other = new NodeFixture();
  const one = h.manager.register(first.element, "auto");
  const two = h.manager.register(other.element, "auto");
  assert.equal(h.frames.size, 0);
  h.visible(first); h.visible(other); h.flushFrames();
  assert.ok(first.playing && other.playing);
  assert.equal(h.timers.size, 1, "all finite animations share a timer");
  assert.equal(first.reads + other.reads, 1, "batch restart uses a single style flush");
  h.advance(901);
  assert.equal(first.playing, false);
  assert.equal(first.dataset.motionActive, "false");
  h.visible(first, false); h.visible(first); h.flushFrames();
  assert.equal(first.playing, false, "scrolling back does not replay every icon");
  h.click(first, 0); h.flushFrames();
  assert.ok(first.playing, "native keyboard activation has click detail zero");
  assert.equal(other.playing, false);
  one.dispose(); two.dispose();
});

test("once, none, loop, and explicit triggers retain their separate behavior", () => {
  const h = harness();
  const button = new NodeFixture(); button.interactive = true;
  const nodes = Array.from({ length: 4 }, () => { const node = new NodeFixture(); node.parent = button; return node; });
  const subscriptions = (["auto", "once", "none", "loop"] as const).map((mode, i) => h.manager.register(nodes[i].element, mode));
  nodes.forEach((node) => h.visible(node)); h.flushFrames();
  assert.deepEqual(nodes.map((node) => node.playing), [true, true, false, false]);
  assert.equal(nodes[3].dataset.motionActive, "true");
  assert.ok(nodes[3].classes.has("adse-icon-loop"));
  h.advance(901);
  h.click(button);
  subscriptions[0].replay(); // Same button's trigger and delegated event must coalesce.
  h.flushFrames();
  assert.deepEqual(nodes.map((node) => node.playing), [true, false, false, false]);
  assert.equal(nodes[0].reads, 2);
  h.advance(901);
  subscriptions[1].replay(); subscriptions[2].replay(); h.flushFrames();
  assert.ok(nodes[1].playing && nodes[2].playing, "explicit trigger remains available to callers");
  subscriptions.forEach((subscription) => subscription.dispose());
});

test("background, offscreen, and system preference pause loops and suppress queued play", () => {
  const h = harness({ reduced: true });
  const finite = new NodeFixture();
  const loop = new NodeFixture();
  const one = h.manager.register(finite.element, "auto");
  const two = h.manager.register(loop.element, "loop");
  h.visible(finite); h.visible(loop); h.flushFrames();
  assert.equal(finite.playing, false);
  assert.equal(loop.dataset.motionActive, "false");
  h.reduce(false); h.flushFrames();
  assert.ok(finite.playing, "first allowed appearance still animates");
  assert.equal(loop.dataset.motionActive, "true");
  h.hidden(true);
  assert.equal(finite.playing, false);
  assert.equal(loop.dataset.motionActive, "false");
  h.hidden(false);
  assert.equal(finite.playing, false);
  assert.equal(loop.dataset.motionActive, "true");
  h.visible(loop, false);
  assert.equal(loop.dataset.motionActive, "false");
  h.visible(loop);
  assert.equal(loop.dataset.motionActive, "true");
  h.reduce(true);
  one.replay(); h.flushFrames();
  assert.equal(finite.playing, false);
  assert.equal(loop.dataset.motionActive, "false");
  one.dispose(); two.dispose();
});

test("many icons share listeners and observer, and StrictMode cleanup can remount safely", () => {
  const h = harness();
  const nodes = Array.from({ length: 80 }, () => new NodeFixture());
  const subscriptions = nodes.map((node) => h.manager.register(node.element, "auto"));
  assert.equal(h.observersCreated, 1);
  assert.equal(h.listeners.get("click")?.size, 1);
  assert.equal(h.listeners.get("visibilitychange")?.size, 1);
  assert.equal(h.preferenceListeners.size, 1);
  h.visible(nodes[0]);
  assert.equal(h.frames.size, 1);
  subscriptions.forEach((subscription) => subscription.dispose());
  assert.equal(h.observed.size, 0);
  assert.equal(h.frames.size + h.timers.size, 0);
  assert.equal(h.listeners.get("click")?.size, 0);
  assert.equal(h.preferenceListeners.size, 0);
  assert.equal(h.disconnects, 1);
  const remounted = h.manager.register(nodes[0].element, "auto");
  h.visible(nodes[0]); h.flushFrames();
  assert.ok(nodes[0].playing);
  assert.equal(h.observersCreated, 2);
  remounted.dispose();
});

test("without IntersectionObserver icons still animate and release their resources", () => {
  const h = harness({ observer: false });
  const node = new NodeFixture();
  const subscription = h.manager.register(node.element, "auto");
  h.flushFrames();
  assert.ok(node.playing);
  subscription.dispose();
  assert.equal(h.frames.size + h.timers.size, 0);
});

test("every exported icon renders real animated parts for finite and explicit loop modes", () => {
  const css = readFileSync(new URL("../styles/icon-animations.css", import.meta.url), "utf8").split("/* BrandLogo")[0];
  assert.equal(ICON_NAMES.length, 45);
  for (const name of ICON_NAMES) {
    const markup = renderToStaticMarkup(React.createElement(Icon, { name }));
    assert.ok(markup.includes(`data-adse-icon="${name}"`), name);
    assert.ok(markup.includes('data-icon-motion="auto"'), `${name} defaults to first-appearance motion`);
    const parts = [...markup.matchAll(/class="ip (ip-[^"]+)"/g)].map((match) => match[1]);
    const activeParts = parts.filter((part) => css.includes(`:is(.adse-icon-play, .adse-icon-loop) .${part} {`));
    assert.ok(activeParts.length, `${name} has a real SVG part with a finite and loop choreography`);
    for (const part of activeParts) {
      const rule = css.match(new RegExp(`\\.${part} \\{[^}]*animation: (\\w+) ([0-9]+)ms`));
      assert.ok(rule, `${name}/${part} declares a finite motion`);
      assert.ok(Number(rule[2]) >= 400 && Number(rule[2]) <= 800, `${name} finishes promptly`);
      assert.ok(css.includes(`@keyframes ${rule[1]} {`), `${name}'s motion exists`);
    }
  }
  assert.ok(css.includes('.adse-icon-loop .ip-sync-arrows { animation: ipRotateFull 1.9s linear infinite; }'));
  assert.ok(css.includes('.adse-icon-chevron-left .ip-chevron-nudge { animation-name: ipShiftXRev; }'));
  assert.ok(css.includes('.adse-icon[data-motion-active="false"] svg .ip { animation-play-state: paused !important; }'));
});
