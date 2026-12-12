import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import {
  cloudOwner,
  cloudScopeKey,
  stateForCloudScope,
  type CloudStateScope,
} from "./cloudStateScope";
const a: CloudStateScope = {
  project: "https://example.supabase.co",
  userId: "user-a",
  roomId: "room-a",
};
const b: CloudStateScope = {
  project: "https://example.supabase.co",
  userId: "user-b",
  roomId: "room-b",
};
describe("account scoped records", () => {
  it("baska hesabin yerel kayitlarini yeni ortak alana tasimaz", () => {
    const defaults = createInitialAppState();
    const legacy = {
      ...defaults,
      loveNotes: [
        {
          id: "private-a",
          author: "adil" as const,
          text: "A'nin notu",
          createdAt: "2026-12-12",
          updatedAt: 1,
        },
      ],
    };
    const selected = stateForCloudScope({
      defaults,
      legacy,
      scoped: null,
      previous: legacy,
      previousScope: a,
      nextScope: b,
      claimedOwner: cloudOwner(a),
    });
    assert.equal(selected.loveNotes.length, 0);
    assert.notEqual(cloudScopeKey(a), cloudScopeKey(b));
  });
  it("ilk hesaba eski kayitlari ve ayni hesabin yeni oda olusturma asamasindaki duzenlemelerini korur", () => {
    const defaults = createInitialAppState();
    const legacy = {
      ...defaults,
      lastModifiedAt: defaults.lastModifiedAt + 10,
    };
    assert.equal(
      stateForCloudScope({
        defaults,
        legacy,
        scoped: null,
        previous: defaults,
        previousScope: null,
        nextScope: a,
        claimedOwner: null,
      }).lastModifiedAt,
      legacy.lastModifiedAt,
    );
    assert.equal(
      stateForCloudScope({
        defaults,
        legacy: defaults,
        scoped: null,
        previous: legacy,
        previousScope: { ...a, roomId: null },
        nextScope: a,
        claimedOwner: cloudOwner(a),
      }),
      legacy,
    );
  });
  it("cikis yerel onizleme verisini geri acar, buluttan gelen diger kullanicinin verisini kopyalamaz", () => {
    const defaults = createInitialAppState();
    const cloud = { ...defaults, lastModifiedAt: defaults.lastModifiedAt + 20 };
    assert.deepEqual(
      stateForCloudScope({
        defaults,
        legacy: defaults,
        scoped: null,
        previous: cloud,
        previousScope: a,
        nextScope: null,
        claimedOwner: cloudOwner(a),
      }),
      defaults,
    );
  });
});
