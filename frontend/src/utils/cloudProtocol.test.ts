import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import {
  normalizeInviteToken,
  normalizeDeviceRecoveryKey,
  parseCloudRoom,
  roomPresence,
  syncWithRevision,
  type CloudRoom,
} from "./cloudProtocol";

const now = Date.parse("2026-12-12T11:00:00Z");
function fixture(): CloudRoom {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    partner: "adil",
    revision: 0,
    serverNow: new Date(now).toISOString(),
    members: [
      {
        userId: "22222222-2222-4222-8222-222222222222",
        partner: "adil",
        lastSeenAt: new Date(now).toISOString(),
        activeUntil: new Date(now + 45000).toISOString(),
      },
      {
        userId: "33333333-3333-4333-8333-333333333333",
        partner: "sevgi",
        lastSeenAt: new Date(now - 60000).toISOString(),
        activeUntil: new Date(now - 15000).toISOString(),
      },
    ],
  };
}
describe("private cloud protocol", () => {
  it("dogrulanmis sunucu kayitlari olmadan cevrimici gostermez", () => {
    const room = fixture();
    for (const connection of ["connecting", "offline", "error"] as const) {
      const presence = roomPresence(room, connection, now);
      assert.equal(presence.partners.adil.status, "unknown");
      assert.equal(presence.partners.sevgi.status, "unknown");
    }
    const presence = roomPresence(room, "connected", now);
    assert.equal(presence.partners.adil.status, "online");
    assert.equal(presence.partners.sevgi.status, "offline");
    assert.equal(
      roomPresence(room, "connected", now + 45000).partners.adil.status,
      "offline",
    );
  });
  it("eslesmeyen profil veya sahte iki-kisilik uye kaydini reddeder", () => {
    const room = fixture();
    assert.deepEqual(parseCloudRoom(room), room);
    assert.throws(() =>
      parseCloudRoom({
        ...room,
        members: [{ ...room.members[0], partner: "sevgi" }],
      }),
    );
    assert.throws(() =>
      parseCloudRoom({ ...room, members: [room.members[0], room.members[0]] }),
    );
    assert.throws(() => parseCloudRoom({ ...room, id: "-".repeat(36) }));
    assert.throws(() => parseCloudRoom({ ...room, revision: -1 }));
    assert.throws(() =>
      parseCloudRoom({
        ...room,
        members: [{ ...room.members[0], activeUntil: "never" }],
      }),
    );
  });
  it("katilim kodunu yalnizca tek amacli 256-bit belirtec olarak kabul eder", () => {
    assert.equal(
      normalizeInviteToken(" A".trim() + "B".repeat(63)),
      "a" + "b".repeat(63),
    );
    for (const token of [
      "ADIL-SEVGI",
      "ghp_token",
      "sb_secret_token",
      "https://example.org/#invite=" + "a".repeat(64),
    ]) {
      assert.throws(() => normalizeInviteToken(token));
    }
  });
  it("cihaz kurtarma anahtari yalnizca tam 256-bit belirtec kabul eder", () => {
    assert.equal(
      normalizeDeviceRecoveryKey("  " + "AB".repeat(32) + "  "),
      "ab".repeat(32),
    );
    for (const value of [
      "adil",
      "a".repeat(63),
      "a".repeat(65),
      "sb_secret_anything",
      "https://example.org/#recover=" + "a".repeat(64),
    ]) {
      assert.throws(() => normalizeDeviceRecoveryKey(value), /Giriş anahtarı/);
    }
  });
  it("diger telefon once yazarsa yeni surumu okuyup yerel degisikligi yeniden birlestirir", async () => {
    const base = createInitialAppState();
    const movie = {
      id: "local",
      title: "Bizim filmimiz",
      genre: "Dram",
      mediaType: "film" as const,
      status: "watchlist" as const,
      addedBy: "adil" as const,
      note: "",
      ratings: {},
      updatedAt: base.lastModifiedAt + 1,
    };
    let current = { ...base, movies: [movie] };
    let reads = 0;
    const writes: {
      revision: number;
      noteCount: number;
      movieCount: number;
    }[] = [];
    const result = await syncWithRevision(
      () => current,
      async () => {
        reads += 1;
        return {
          revision: reads - 1,
          payload:
            reads === 1
              ? base
              : {
                  ...base,
                  loveNotes: [
                    {
                      id: "remote",
                      text: "Sevgi'nin notu",
                      author: "sevgi",
                      createdAt: "2026-12-12",
                      updatedAt: base.lastModifiedAt + 2,
                    },
                  ],
                },
        };
      },
      async (state, revision) => {
        writes.push({
          revision,
          noteCount: state.loveNotes.length,
          movieCount: state.movies.length,
        });
        if (writes.length === 1) return { applied: false, revision: 1 };
        current = {
          ...current,
          movies: [{ ...movie, deleted: true, updatedAt: movie.updatedAt + 5 }],
        };
        return { applied: true, revision: 2 };
      },
    );
    assert.equal(reads, 2);
    assert.deepEqual(writes, [
      { revision: 0, noteCount: 0, movieCount: 1 },
      { revision: 1, noteCount: 1, movieCount: 1 },
    ]);
    assert.equal(result.loveNotes[0].text, "Sevgi'nin notu");
    assert.equal(result.movies[0].deleted, true);
  });
  it("degismeyen uzak guncellemeyi yeniden yazip realtime dongusu olusturmaz", async () => {
    const base = createInitialAppState();
    const reordered = Object.fromEntries(
      Object.entries(base).reverse(),
    ) as typeof base;
    let writes = 0;
    const result = await syncWithRevision(
      () => base,
      async () => ({ payload: reordered, revision: 4 }),
      async () => {
        writes += 1;
        return { applied: true, revision: 5 };
      },
    );
    assert.equal(writes, 0);
    assert.deepEqual(result, base);
  });
  it("ayni kayitlarin farkli sirasi ve undefined alanlar yeni yazim baslatmaz", async () => {
    const base = createInitialAppState();
    const local = {
      ...base,
      savingEntries: [
        {
          id: "saved",
          amount: 20,
          monthKey: "2026-12",
          addedBy: "adil" as const,
          note: "",
          goalId: undefined,
          createdAt: "2026-12-12",
          updatedAt: base.lastModifiedAt,
        },
      ],
    };
    const remote = {
      ...JSON.parse(JSON.stringify(local)),
      activities: [...local.activities].reverse(),
    } as typeof local;
    let writes = 0;
    await syncWithRevision(
      () => local,
      async () => ({ payload: remote, revision: 5 }),
      async () => {
        writes += 1;
        return { applied: true, revision: 6 };
      },
    );
    assert.equal(writes, 0);
  });
  it("surekli cakismada sonsuz yazma yapmaz ve yerel kayitlari degistirmez", async () => {
    const base = createInitialAppState();
    const copy = structuredClone(base);
    const local = { ...base, lastModifiedAt: base.lastModifiedAt + 1 };
    let writes = 0;
    await assert.rejects(
      syncWithRevision(
        () => local,
        async () => ({ payload: base, revision: writes }),
        async () => {
          writes += 1;
          return { applied: false, revision: writes };
        },
        3,
      ),
      /aynı anda/,
    );
    assert.equal(writes, 3);
    assert.deepEqual(base, copy);
  });
});
