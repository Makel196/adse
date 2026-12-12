import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createCloudEpoch,
  newPresenceInstanceId,
  matchesCloudAuth,
} from "./cloudEpoch";

describe("cloud async ownership", () => {
  it("eski hesabin geciken oda cevabini yeni hesabin onbellegine uygulamaz", async () => {
    const epoch = createCloudEpoch();
    epoch.observe("adil-account");
    const request = epoch.capture();
    let release!: (room: string) => void;
    const delayed = new Promise<string>((resolve) => {
      release = resolve;
    });
    let cached = "sevgi-room";
    const pending = delayed.then((room) => {
      if (epoch.current(request)) cached = room;
    });
    epoch.observe("sevgi-account");
    release("adil-room");
    await pending;
    assert.equal(cached, "sevgi-room");
  });
  it("ayni hesabin token yenilemesi gecerli istegi iptal etmez, cikis ve proje degisimi eder", () => {
    const epoch = createCloudEpoch();
    epoch.observe("account");
    const request = epoch.capture();
    assert.equal(epoch.observe("account"), false);
    assert.equal(epoch.current(request), true);
    epoch.invalidate();
    assert.equal(epoch.current(request), false);
    const next = epoch.capture();
    epoch.observe(null);
    assert.equal(epoch.current(next), false);
  });
  it("sifresiz cihaz girisi e-posta aramadan anonim kimligi kabul eder, baska giris turunu kabul etmez", () => {
    const device = { id: "device-user", email: null, isAnonymous: true };
    assert.equal(matchesCloudAuth("device", device), true);
    assert.equal(
      matchesCloudAuth("device", {
        id: "mail-user",
        email: "adil@example.com",
        isAnonymous: false,
      }),
      false,
    );
    assert.equal(matchesCloudAuth("device", null), false);
    assert.equal(
      matchesCloudAuth(
        "signin",
        { id: "mail-user", email: "ADIL@example.com" },
        "adil@example.com",
      ),
      true,
    );
    assert.equal(matchesCloudAuth("signout", null), true);
  });
  it("her canli abonelik ayri bir sekme cihaz kimligi alir", () => {
    const first = newPresenceInstanceId();
    const second = newPresenceInstanceId();
    assert.match(
      first,
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
    assert.notEqual(first, second);
  });
});
