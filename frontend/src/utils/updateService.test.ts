import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { applyUpdate, checkForUpdate } from "../services/updateService";

const manifest = {
  version: "2.1.1",
  buildId: "2.1.1-new",
  builtAt: "2026-12-12T12:00:00Z",
  android: { runtimeVersion: "2.1", version: "2.1.0", versionCode: 4 },
};

class Worker extends EventTarget {
  state: ServiceWorkerState = "installing";
  messages: unknown[] = [];
  postMessage(message: unknown) { this.messages.push(message); }
  change(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class Registration extends EventTarget {
  active: Worker | null = null;
  installing: Worker | null = null;
  waiting: Worker | null = null;
  update = async () => {};
}

class Container extends EventTarget {
  controller: Worker | null = null;
  constructor(readonly registration: Registration) { super(); }
  getRegistration = async () => this.registration;
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("app version delivery", () => {
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  let reloads = 0;
  let deletedCaches: string[] = [];
  const setGlobal = (name: string, value: unknown) => {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  };

  beforeEach(() => {
    for (const name of ["fetch", "window", "navigator", "__ADSE_APP_VERSION__", "__ADSE_BUILD_ID__"]) {
      descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    }
    reloads = 0;
    deletedCaches = [];
    setGlobal("__ADSE_APP_VERSION__", "2.1.0");
    setGlobal("__ADSE_BUILD_ID__", "2.1.0-old");
    setGlobal("fetch", async () => Response.json(manifest));
    setGlobal("navigator", {});
    setGlobal("window", {
      location: {
        href: "https://makel196.github.io/adse/",
        replace: () => { reloads++; },
      },
      caches: {
        keys: async () => ["adse-cache-working", "other-app"],
        delete: async (name: string) => { deletedCaches.push(name); return true; },
      },
    });
  });

  afterEach(() => {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  it("detects a different web build and retains native release metadata", async () => {
    const result = await checkForUpdate();
    assert.equal(result.status, "success");
    assert.equal(result.error, null);
    assert.equal(result.hasUpdate, true);
    assert.deepEqual(result.remote?.android, manifest.android);
  });

  it("retains complete immutable APK integrity metadata without weakening legacy web checks", async () => {
    const android = { runtimeVersion: "2.6", version: "2.6.0", versionCode: 7,
      sha256: "a".repeat(64), size: 1024, url: "https://github.com/Makel196/adse/releases/download/v2.6.0/ADSE.apk" };
    setGlobal("fetch", async () => Response.json({ ...manifest, android }));
    assert.deepEqual((await checkForUpdate()).remote?.android, android);
    setGlobal("fetch", async () => Response.json({ ...manifest, android: { ...android, url: "https://example.com/app.apk" } }));
    const malformed = await checkForUpdate();
    assert.equal(malformed.status, "success");
    assert.equal(malformed.hasUpdate, true);
    assert.deepEqual(malformed.remote?.android, { runtimeVersion: "2.6", version: "2.6.0", versionCode: 7 });
  });

  it("distinguishes a current build from a failed check", async () => {
    setGlobal("__ADSE_BUILD_ID__", manifest.buildId);
    const result = await checkForUpdate();
    assert.equal(result.status, "success");
    assert.equal(result.hasUpdate, false);
    assert.equal(result.remote?.buildId, manifest.buildId);
  });

  it("reports offline, HTTP and invalid-manifest failures instead of success", async () => {
    for (const fetcher of [
      async () => { throw new TypeError("offline"); },
      async () => new Response("unavailable", { status: 503 }),
      async () => Response.json({ buildId: "new" }),
      async () => new Response("<html>bad response</html>"),
    ]) {
      setGlobal("fetch", fetcher);
      const result = await checkForUpdate();
      assert.equal(result.status, "error");
      assert.ok(result.error);
      assert.equal(result.remote, null);
    }
  });

  it("deduplicates overlapping resume/manual checks and permits a later retry", async () => {
    let resolveFetch!: (response: Response) => void;
    let requests = 0;
    setGlobal("fetch", () => {
      requests++;
      return new Promise<Response>((resolve) => { resolveFetch = resolve; });
    });
    const first = checkForUpdate();
    const second = checkForUpdate();
    assert.equal(first, second);
    assert.equal(requests, 1);
    resolveFetch(Response.json(manifest));
    assert.equal((await first).hasUpdate, true);
    setGlobal("fetch", async () => { requests++; return Response.json(manifest); });
    await checkForUpdate();
    assert.equal(requests, 2);
  });

  it("waits for installation and controller takeover before reloading", async () => {
    const oldWorker = new Worker();
    oldWorker.state = "activated";
    const next = new Worker();
    const reg = new Registration();
    reg.active = oldWorker;
    const container = new Container(reg);
    container.controller = oldWorker;
    reg.update = async () => {
      reg.installing = next;
      reg.dispatchEvent(new Event("updatefound"));
    };
    setGlobal("navigator", { serviceWorker: container });
    const updating = applyUpdate();
    await flush();
    assert.equal(reloads, 0);
    next.change("installed");
    assert.deepEqual(next.messages, [{ type: "SKIP_WAITING" }]);
    next.change("activating");
    await flush();
    assert.equal(reloads, 0);
    reg.active = next;
    reg.installing = null;
    next.change("activated");
    await flush();
    assert.equal(reloads, 0);
    container.controller = next;
    container.dispatchEvent(new Event("controllerchange"));
    await updating;
    assert.equal(reloads, 1);
    assert.deepEqual(deletedCaches, []);
  });

  it("does not clear caches or reload when the new worker fails to install", async () => {
    const next = new Worker();
    const reg = new Registration();
    reg.update = async () => {
      reg.installing = next;
      reg.dispatchEvent(new Event("updatefound"));
    };
    setGlobal("navigator", { serviceWorker: new Container(reg) });
    const updating = applyUpdate();
    const failure = assert.rejects(updating, /indirilemedi/);
    await flush();
    next.change("redundant");
    await failure;
    assert.equal(reloads, 0);
    assert.deepEqual(deletedCaches, []);
  });

  it("does not reload or alter caches if the connection or worker update fails", async () => {
    setGlobal("fetch", async () => { throw new TypeError("offline"); });
    await assert.rejects(applyUpdate(), /İnternet bağlantını/);
    setGlobal("fetch", async () => Response.json(manifest));
    const reg = new Registration();
    reg.update = async () => { throw new TypeError("worker download failed"); };
    setGlobal("navigator", { serviceWorker: new Container(reg) });
    await assert.rejects(applyUpdate(), /indirilemedi/);
    assert.equal(reloads, 0);
    assert.deepEqual(deletedCaches, []);
  });

  it("detects an installer that fails before registration.update resolves", async () => {
    const next = new Worker();
    const reg = new Registration();
    reg.update = async () => {
      reg.installing = next;
      reg.dispatchEvent(new Event("updatefound"));
      next.change("redundant");
      reg.installing = null;
    };
    setGlobal("navigator", { serviceWorker: new Container(reg) });
    await assert.rejects(applyUpdate(), /indirilemedi/);
    assert.equal(reloads, 0);
    assert.deepEqual(deletedCaches, []);
  });

  it("activates an already-waiting worker before reloading", async () => {
    const reg = new Registration();
    const next = new Worker();
    next.state = "installed";
    reg.waiting = next;
    const container = new Container(reg);
    setGlobal("navigator", { serviceWorker: container });
    const updating = applyUpdate();
    await flush();
    assert.deepEqual(next.messages, [{ type: "SKIP_WAITING" }]);
    assert.equal(reloads, 0);
    container.controller = next;
    next.change("activated");
    await updating;
    assert.equal(reloads, 1);
    assert.deepEqual(deletedCaches, []);
  });

  it("reloads an already-current worker without waiting for another installation", async () => {
    const reg = new Registration();
    const active = new Worker();
    active.state = "activated";
    reg.active = active;
    const container = new Container(reg);
    container.controller = active;
    setGlobal("navigator", { serviceWorker: container });
    await applyUpdate();
    assert.equal(reloads, 1);
    assert.deepEqual(deletedCaches, []);
  });

  it("bypasses cached HTML without a worker while preserving origin, invitation and hash", async () => {
    const original = "https://makel196.github.io/adse/?invite=our%20private%20world&theme=dark&adse_update=old&adse_update=older#join";
    let destination: string | null = null;
    setGlobal("window", {
      location: { href: original, replace: (url: string) => { destination = url; } },
    });
    await applyUpdate();
    assert.ok(destination);
    const fresh = new URL(destination);
    const current = new URL(original);
    assert.equal(fresh.origin, current.origin);
    assert.equal(fresh.pathname, current.pathname);
    assert.equal(fresh.searchParams.get("invite"), "our private world");
    assert.equal(fresh.searchParams.get("theme"), "dark");
    assert.deepEqual(fresh.searchParams.getAll("adse_update"), [manifest.buildId]);
    assert.equal(fresh.hash, "#join");
  });
});
