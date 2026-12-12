import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { describe, it } from "node:test";

const buildId = "offline-test-build";
const currentCache = `adse-cache-${buildId}`;
const scope = "https://example.test/AD-SE/";
type WorkerRequest = { url: string; method: string; mode: string };

function createWorker(failedAsset?: string) {
  const handlers = new Map<string, (event: unknown) => void>();
  const stores = new Map<string, Map<string, Response>>();
  const deleted: string[] = [];
  const networkCalls: { url: string; cache?: string }[] = [];
  let offline = false;
  let skipped = 0;
  const key = (request: string | WorkerRequest) =>
    new URL(typeof request === "string" ? request : request.url, scope).href;
  const networkFetch = async (
    request: string | WorkerRequest,
    options?: { cache?: string },
  ) => {
    const url = key(request);
    networkCalls.push({ url, cache: options?.cache });
    if (offline) throw new TypeError("Network unavailable");
    if (failedAsset && url.includes(failedAsset)) {
      return new Response("Unavailable", { status: 503 });
    }
    const pathname = new URL(url).pathname;
    const contentType = pathname.endsWith(".js")
      ? "text/javascript"
      : pathname.endsWith(".css")
        ? "text/css"
        : pathname.endsWith(".json")
          ? "application/json"
          : "text/html";
    return new Response(`network:${url}`, {
      headers: { "Content-Type": contentType },
    });
  };
  const cacheStorage = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name)!;
      return {
        // Cache.addAll commits the batch only when every response succeeds.
        addAll: async (assets: string[]) => {
          const responses = await Promise.all(
            assets.map(async (asset) => {
              const response = await networkFetch(asset);
              if (!response.ok) throw new TypeError("Precache failed");
              return [key(asset), response] as const;
            }),
          );
          responses.forEach(([url, response]) => entries.set(url, response));
        },
        put: async (request: string | WorkerRequest, response: Response) => {
          entries.set(key(request), response.clone());
        },
      };
    },
    match: async (request: string | WorkerRequest) => {
      for (const entries of stores.values()) {
        const response = entries.get(key(request));
        if (response) return response.clone();
      }
    },
    keys: async () => Array.from(stores.keys()),
    delete: async (name: string) => {
      deleted.push(name);
      return stores.delete(name);
    },
  };
  const source = fs
    .readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8")
    .replaceAll("__ADSE_CACHE_VERSION__", currentCache)
    .replaceAll("__ADSE_BUILD_ID__", buildId);
  vm.runInNewContext(source, {
    URL,
    Response,
    fetch: networkFetch,
    caches: cacheStorage,
    self: {
      location: { origin: new URL(scope).origin },
      addEventListener: (name: string, handler: (event: unknown) => void) =>
        handlers.set(name, handler),
      skipWaiting: async () => { skipped += 1; },
      clients: { claim: async () => undefined },
    },
  });
  const runLifecycle = async (name: "install" | "activate") => {
    let work: Promise<unknown> | undefined;
    handlers.get(name)!({ waitUntil: (pending: Promise<unknown>) => { work = pending; } });
    assert.ok(work);
    await work;
  };
  const request = (path: string, mode = "cors") => {
    let work: Promise<Response> | undefined;
    handlers.get("fetch")!({
      request: { url: key(path), method: "GET", mode },
      respondWith: (pending: Promise<Response>) => { work = pending; },
    });
    assert.ok(work);
    return work;
  };
  return {
    stores,
    deleted,
    networkCalls,
    runLifecycle,
    request,
    get skipped() { return skipped; },
    goOffline: () => { offline = true; },
  };
}

describe("service worker offline shell", () => {
  it("a single successful install caches the exact versioned bundles before activation", async () => {
    const worker = createWorker();
    worker.stores.set("adse-cache-previous", new Map());
    worker.stores.set("another-app-cache", new Map());
    await worker.runLifecycle("install");
    assert.equal(worker.skipped, 1);
    const entries = worker.stores.get(currentCache)!;
    for (const asset of ["app.js", "app.css"]) {
      assert.ok(entries.has(`${scope}assets/${asset}?v=${buildId}`));
      assert.equal(entries.has(`${scope}assets/${asset}`), false);
    }
    await worker.runLifecycle("activate");
    assert.deepEqual(worker.deleted, ["adse-cache-previous"]);
    assert.ok(worker.stores.has("another-app-cache"));

    worker.goOffline();
    for (const [asset, contentType] of [["app.js", "text/javascript"], ["app.css", "text/css"]]) {
      const response = await worker.request(`./assets/${asset}?v=${buildId}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("Content-Type"), contentType);
      assert.equal(await response.text(), `network:${scope}assets/${asset}?v=${buildId}`);
    }
    const page = await worker.request("./offline-route", "navigate");
    assert.equal(await page.text(), `network:${scope}index.html`);
  });

  it("failed precaching rejects installation without skipping or deleting healthy caches", async () => {
    const worker = createWorker("/assets/app.css");
    const previous = new Map([[`${scope}index.html`, new Response("healthy previous page")]]);
    worker.stores.set("adse-cache-previous", previous);
    await assert.rejects(worker.runLifecycle("install"), /Precache failed/);
    assert.equal(worker.skipped, 0);
    assert.deepEqual(worker.deleted, []);
    assert.equal(worker.stores.get("adse-cache-previous"), previous);
    assert.equal(await previous.get(`${scope}index.html`)!.text(), "healthy previous page");
  });

  it("offline bundle misses fail as resources while page requests receive the shell", async () => {
    const worker = createWorker();
    await worker.runLifecycle("install");
    worker.goOffline();
    for (const asset of ["app.js", "app.css"]) {
      const response = await worker.request(`./assets/${asset}?v=missing-build`);
      assert.equal(response.type, "error");
      assert.equal(await response.text(), "");
    }
    const html = await worker.request("./unvisited.html");
    assert.equal(await html.text(), `network:${scope}index.html`);
    await assert.rejects(worker.request("./missing-image.png"), /Network unavailable/);
  });

  it("version.json always uses the network, including when a cached copy exists", async () => {
    const worker = createWorker();
    await worker.runLifecycle("install");
    worker.stores.get(currentCache)!.set(`${scope}version.json`, new Response("stale version"));
    const live = await worker.request("./version.json");
    assert.equal(await live.text(), `network:${scope}version.json`);
    assert.deepEqual(worker.networkCalls.at(-1), { url: `${scope}version.json`, cache: "no-store" });
    worker.goOffline();
    await assert.rejects(worker.request("./version.json"), /Network unavailable/);
  });
});
