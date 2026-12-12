import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCloudEpoch, newPresenceInstanceId } from "./cloudEpoch";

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
