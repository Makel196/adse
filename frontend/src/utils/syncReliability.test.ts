import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { createSyncQueue, syncNow } from "../services/syncManager";
import { DEFAULT_SYNC_CONFIG } from "../services/storageService";
import { mergeAppState } from "./mergeState";

describe("sync reliability", () => {
  it("yavas okuma sirasinda eklenen kayitlari buluta gonderir", async () => {
    const originalFetch = globalThis.fetch;
    const base = createInitialAppState();
    const movie: (typeof base.movies)[number] = {
      id: "movie-template", title: "Test Filmi", mediaType: "film", genre: "Dram",
      status: "watchlist", addedBy: "adil", note: "", ratings: {}, updatedAt: base.lastModifiedAt,
    };
    let current = { ...base, movies: [] as typeof base.movies };
    const remote = {
      ...base,
      movies: [{ ...movie, id: "remote-movie" }],
    };
    let releaseRead!: (value: Response) => void;
    const delayedRead = new Promise<Response>((resolve) => { releaseRead = resolve; });
    let pushed: typeof base | undefined;
    globalThis.fetch = async (_input, init) => {
      if (init?.method === "GET") return delayedRead;
      const request = JSON.parse(String(init?.body));
      pushed = JSON.parse(request.files["adse-couple-data.json"].content);
      return new Response("{}", { status: 200 });
    };
    try {
      const pending = syncNow(current, {
        ...DEFAULT_SYNC_CONFIG,
        mode: "github",
        githubToken: "test-token",
        githubGistId: "test-room",
      }, () => current);
      current = {
        ...current,
        movies: [{ ...movie, id: "local-movie", updatedAt: base.lastModifiedAt + 1 }],
        lastModifiedAt: base.lastModifiedAt + 1,
      };
      releaseRead(new Response(JSON.stringify({ files: {
        "adse-couple-data.json": { content: JSON.stringify(remote) },
      } }), { status: 200 }));
      const result = await pending;
      assert.deepEqual(new Set(pushed?.movies.map((m) => m.id)), new Set(["local-movie", "remote-movie"]));

      // A further edit can happen after upload began, before the response is applied.
      const duringWrite = {
        ...current,
        movies: current.movies.map((m) => ({ ...m, deleted: true, updatedAt: m.updatedAt + 1 })),
        lastModifiedAt: current.lastModifiedAt + 1,
      };
      const applied = mergeAppState(duringWrite, result.mergedState);
      assert.equal(applied.movies.find((m) => m.id === "local-movie")?.deleted, true);
      assert.ok(applied.movies.some((m) => m.id === "remote-movie"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("odak ve manuel esitlemeyi paralel yazmadan siralar, hatadan sonra devam eder", async () => {
    const enqueue = createSyncQueue();
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => { release = resolve; });
    const events: string[] = [];
    const first = enqueue(async () => {
      events.push("first-start");
      await delayed;
      events.push("first-end");
      throw new Error("offline");
    });
    const failed = assert.rejects(first, /offline/);
    const second = enqueue(async () => { events.push("second-start"); });
    await Promise.resolve();
    assert.deepEqual(events, ["first-start"]);
    release();
    await Promise.all([failed, second]);
    assert.deepEqual(events, ["first-start", "first-end", "second-start"]);
  });
});
