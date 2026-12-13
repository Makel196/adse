import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import type * as Target from "../hooks/useNotificationTarget";

const source = buildSync({
  entryPoints: [fileURLToPath(new URL("../hooks/useNotificationTarget.ts", import.meta.url))],
  bundle: true, write: false, format: "cjs", platform: "browser", external: ["react"],
}).outputFiles[0].text;

function setup(reduced = false, previousClip?: string) {
  let effect: () => void | (() => void) = () => {};
  let next = 0;
  const handled = { current: null };
  const frames = new Map<number, () => void>();
  const timers = new Map<number, () => void>();
  const classes = new Set<string>();
  const scrolls: ScrollIntoViewOptions[] = [];
  const lookedUp: string[] = [];
  const ringAttributes = new Map<string, string>();
  if (previousClip !== undefined) ringAttributes.set("clip-path", previousClip);
  const ring = {
    getAttribute: (name: string) => ringAttributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => ringAttributes.set(name, value),
    removeAttribute: (name: string) => ringAttributes.delete(name),
  };
  const paint = {
    querySelector: (selector: string) => selector === ":scope > .squircle-focus-ring" ? ring
      : selector === "defs > clipPath[id]" ? { id: "sq-target-card" } : null,
  };
  const element = {
    scrollIntoView: (options: ScrollIntoViewOptions) => scrolls.push(options),
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
    querySelector: (selector: string) => selector === ":scope > .squircle-paint" ? paint : null,
  };
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports,
    require: () => ({ useRef: () => handled, useEffect: (callback: typeof effect) => { effect = callback; } }),
    document: { getElementById: (id: string) => { lookedUp.push(id); return element; } },
    window: {
      requestAnimationFrame: (callback: () => void) => { const id = ++next; frames.set(id, callback); return id; },
      cancelAnimationFrame: (id: number) => frames.delete(id),
      setTimeout: (callback: () => void) => { const id = ++next; timers.set(id, callback); return id; },
      clearTimeout: (id: number) => timers.delete(id),
      matchMedia: () => ({ matches: reduced }),
    },
  });
  const api = module.exports as typeof Target;
  return {
    api, frames, timers, classes, scrolls, lookedUp, ringAttributes,
    render(...args: Parameters<typeof api.useNotificationTarget>) {
      const missing = api.useNotificationTarget(...args);
      const cleanup = effect();
      return { missing, cleanup: typeof cleanup === "function" ? cleanup : () => {} };
    },
    paint() { for (const [id, callback] of [...frames]) { frames.delete(id); callback(); } },
    expire() { for (const [id, callback] of [...timers]) { timers.delete(id); callback(); } },
  };
}

describe("notification record reveal", () => {
  const destination = { id: "event-1", category: "movies", entityId: "movie-1" };

  it("waits for filters to render, then scrolls to the exact card and clears its highlight", () => {
    const h = setup();
    h.render(destination, "movies", true, false);
    h.paint();
    assert.equal(h.scrolls.length, 0);
    const shown = h.render(destination, "movies", true, true);
    h.paint();
    assert.deepEqual(h.lookedUp, [h.api.notificationTargetId("movies", "movie-1")]);
    assert.equal(h.scrolls[0].behavior, "smooth");
    assert.equal(h.scrolls[0].block, "center");
    assert.equal(h.classes.has("notification-record-highlight"), true);
    assert.equal(h.ringAttributes.get("clip-path"), "url(#sq-target-card)", "highlight follows this card's squircle clip rather than spilling over its corners");
    h.expire();
    assert.equal(h.classes.size, 0);
    assert.equal(h.ringAttributes.has("clip-path"), false);
    shown.cleanup();
  });

  it("shows a quiet missing-record result without querying another category or invalid ID", () => {
    const h = setup();
    assert.equal(h.render(destination, "movies", false).missing, true);
    assert.equal(h.render(destination, "music", false).missing, false);
    assert.equal(h.render({ ...destination, entityId: undefined }, "movies", false).missing, false);
    assert.equal(h.render({ ...destination, entityId: "x".repeat(201) }, "movies", false).missing, false);
    h.paint();
    assert.equal(h.lookedUp.length, 0);
    assert.equal(h.scrolls.length, 0);
  });

  it("cancels work on cleanup and reveals a later click on the same record again", () => {
    const h = setup(true, "url(#existing-clip)");
    h.render(destination, "movies", true).cleanup();
    h.paint();
    assert.equal(h.scrolls.length, 0);
    const shown = h.render(destination, "movies", true);
    h.paint();
    assert.equal(h.scrolls[0].behavior, "auto");
    shown.cleanup();
    assert.equal(h.classes.size, 0);
    assert.equal(h.ringAttributes.get("clip-path"), "url(#existing-clip)");
    assert.equal(h.timers.size, 0);
    h.render(destination, "movies", true);
    h.paint();
    assert.equal(h.scrolls.length, 1);
    h.render({ ...destination }, "movies", true);
    h.paint();
    assert.equal(h.scrolls.length, 2);
  });

  it("makes stable distinct DOM IDs for arbitrary record text without a CSS selector", () => {
    const { api } = setup();
    const text = 'Türkçe 🎵 [] " # / \ud800';
    assert.match(api.notificationTargetId("music", text), /^[a-z0-9-]+$/);
    assert.equal(api.notificationTargetId("music", text), api.notificationTargetId("music", text));
    assert.notEqual(api.notificationTargetId("music", text), api.notificationTargetId("notes", text));
  });
});
