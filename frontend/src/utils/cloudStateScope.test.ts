import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import {
  cloudOwner,
  cloudScopeKey,
  hasCloudRoomState,
  rememberCloudRoomState,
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
  it("ilk cloud dunyasina eski veya eslesmemis kayitlari otomatik tasimaz", () => {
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
      defaults.lastModifiedAt,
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
      defaults,
    );
    assert.equal(legacy.lastModifiedAt, defaults.lastModifiedAt + 10);
  });
  it("davetle acilan dunyanin verisini tam hesap ve oda kapsaminda secip sakli kayitlari korur", () => {
    const defaults = createInitialAppState();
    const joined = { ...a, roomId: "joined-world" };
    const unrelated = {
      ...defaults,
      loveNotes: [{ id: "old-unpaired", author: "adil" as const, text: "Eski yerel not", createdAt: "2026-12-12", updatedAt: 5 }],
    };
    const remote = {
      ...defaults,
      partnerProfiles: { adil: { name: "Deniz", updatedAt: 10 }, sevgi: { name: "Ece", updatedAt: 10 } },
      loveNotes: [{ id: "world-note", author: "adil" as const, text: "Ortak notumuz", createdAt: "2026-12-12", updatedAt: 10 }],
      lastModifiedAt: 10,
    };
    rememberCloudRoomState(joined, remote);
    assert.equal(hasCloudRoomState(joined), true);
    const options = {
      defaults, legacy: unrelated, scoped: unrelated,
      previous: unrelated, previousScope: { ...a, roomId: null },
      nextScope: joined, claimedOwner: cloudOwner(a),
    };
    const selected = stateForCloudScope(options);
    assert.deepEqual(selected.loveNotes.map(item => item.id), ["world-note"]);
    assert.equal(selected.partnerProfiles?.sevgi.name, "Ece");
    assert.equal(unrelated.loveNotes[0].text, "Eski yerel not");
    assert.deepEqual(stateForCloudScope({ ...options, scoped: null, nextScope: { ...joined, userId: "another-user" } }), defaults);
    assert.deepEqual(stateForCloudScope({ ...options, scoped: null, nextScope: { ...joined, roomId: "another-room" } }), defaults);
    const edited = { ...remote, lastModifiedAt: 30, loveNotes: [...remote.loveNotes, { id: "offline-edit", author: "sevgi" as const, text: "Telefonda saklı", createdAt: "2026-12-12", updatedAt: 30 }] };
    assert.deepEqual(stateForCloudScope({ ...options, scoped: edited }).loveNotes, edited.loveNotes);
  });
  it("yeni dunya temiz tohumu alir ve ayni kisinin onceki dunyasiyla karismaz", () => {
    const defaults = createInitialAppState();
    const created = { ...a, roomId: "created-world" };
    const seed = {
      ...defaults,
      partnerProfiles: { adil: { name: "Ada", updatedAt: 20 }, sevgi: { name: "Can", updatedAt: 20 } },
      lastModifiedAt: 20,
    };
    rememberCloudRoomState(created, seed);
    const previous = { ...defaults, foods: [{ id: "private-food", name: "Önceki kayıt", category: "tatli" as const, placeName: "", tried: false, addedBy: "adil" as const, ratings: {}, note: "", updatedAt: 10 }] };
    const selected = stateForCloudScope({ defaults, legacy: previous, previous, previousScope: a, nextScope: created, scoped: null, claimedOwner: cloudOwner(a) });
    assert.equal(selected.partnerProfiles?.adil.name, "Ada");
    assert.equal(selected.foods.length, 0);
    assert.equal(selected.specialDates.length, 0);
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
