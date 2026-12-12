import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { describe, it } from "node:test";
import { applyUpdate } from "../services/updateService";

describe("ADSE cache isolation", () => {
  it("service worker activation removes only old ADSE caches", async () => {
    const removed: string[] = [];
    const handlers = new Map<string, (event: unknown) => void>();
    let claimed = false;
    const current = "adse-cache-current";
    const context = vm.createContext({
      self: {
        addEventListener: (name: string, handler: (event: unknown) => void) =>
          handlers.set(name, handler),
        clients: {
          claim: () => {
            claimed = true;
          },
        },
      },
      caches: {
        keys: async () => [
          "kestrim-cache-current",
          "other-app",
          "adse-cache-old",
          current,
          "not-adse-cache-old",
        ],
        delete: async (key: string) => {
          removed.push(key);
          return true;
        },
      },
    });
    const worker = fs
      .readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8")
      .replace("__ADSE_CACHE_VERSION__", current);
    vm.runInContext(worker, context);
    let work: Promise<unknown> | undefined;
    handlers.get("activate")!({
      waitUntil: (pending: Promise<unknown>) => {
        work = pending;
      },
    });
    await work;
    assert.deepEqual(removed, ["adse-cache-old"]);
    assert.equal(claimed, true);
  });

  it("manual app update preserves other applications' origin caches", async () => {
    const removed: string[] = [];
    const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const oldNavigator = Object.getOwnPropertyDescriptor(
      globalThis,
      "navigator",
    );
    let reloaded = false;
    let checked = false;
    let waitingMessage: unknown = null;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        caches: {
          keys: async () => [
            "kestrim-cache-live",
            "adse-cache-old",
            "adse-cache-live",
            "another-pwa",
          ],
          delete: async (key: string) => {
            removed.push(key);
            return true;
          },
        },
        location: {
          reload: () => {
            reloaded = true;
          },
        },
      },
    });
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        serviceWorker: {
          getRegistration: async () => ({
            update: async () => {
              checked = true;
            },
            waiting: {
              postMessage: (message: unknown) => {
                waitingMessage = message;
              },
            },
          }),
        },
      },
    });
    try {
      await applyUpdate();
      assert.deepEqual(removed, ["adse-cache-old", "adse-cache-live"]);
      assert.equal(checked, true);
      assert.deepEqual(waitingMessage, { type: "SKIP_WAITING" });
      assert.equal(reloaded, true);
    } finally {
      if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (oldNavigator)
        Object.defineProperty(globalThis, "navigator", oldNavigator);
      else Reflect.deleteProperty(globalThis, "navigator");
    }
  });
});
