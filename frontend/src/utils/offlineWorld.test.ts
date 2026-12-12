import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialAppState } from "../../../shared/constants/defaults";
import { getStoredCloudUserId } from "../services/cloudService";
import {
  clearOfflineWorld,
  loadOfflineWorld,
  saveOfflineWorld,
  type OfflineWorld,
} from "../services/offlineWorld";
import { cloudScopeKey } from "./cloudStateScope";

const world: OfflineWorld = {
  project: "https://example.supabase.co",
  userId: "11111111-1111-4111-8111-111111111111",
  roomId: "22222222-2222-4222-8222-222222222222",
  partner: "sevgi",
  verifiedAt: 1797033600000,
};

function withStorage(action: (data: Map<string, string>) => void): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
    },
  });
  try {
    action(data);
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
}

function seedWorld(data: Map<string, string>): void {
  saveOfflineWorld(world);
  data.set(cloudScopeKey(world), JSON.stringify(createInitialAppState()));
}

describe("offline world ownership", () => {
  it("restores only a validated saved state for the same project and SDK owner", () => {
    withStorage((data) => {
      seedWorld(data);
      assert.deepEqual(loadOfflineWorld(world.project, world.userId), world);
      assert.equal(loadOfflineWorld(world.project, null), null);
      assert.equal(loadOfflineWorld(world.project, "33333333-3333-4333-8333-333333333333"), null);
      assert.equal(loadOfflineWorld("https://other.supabase.co", world.userId), null);
    });
  });

  it("requires the exact room's saved records rather than legacy or unpaired data", () => {
    withStorage((data) => {
      saveOfflineWorld(world);
      data.set("adse_state_v1", JSON.stringify(createInitialAppState()));
      data.set(cloudScopeKey({ ...world, roomId: null }), JSON.stringify(createInitialAppState()));
      assert.equal(loadOfflineWorld(world.project, world.userId), null);
    });
  });

  it("rejects corrupt metadata and corrupt cached state", () => {
    withStorage((data) => {
      seedWorld(data);
      data.set(cloudScopeKey(world), JSON.stringify({ version: 1, movies: "broken" }));
      assert.equal(loadOfflineWorld(world.project, world.userId), null);
      seedWorld(data);
      data.set("adse_offline_world_v1", JSON.stringify({ ...world, partner: "stranger" }));
      assert.equal(loadOfflineWorld(world.project, world.userId), null);
      data.set("adse_offline_world_v1", "invalid-json");
      assert.equal(loadOfflineWorld(world.project, world.userId), null);
    });
  });

  it("invalidates offline access without deleting saved edits", () => {
    withStorage((data) => {
      seedWorld(data);
      const saved = data.get(cloudScopeKey(world));
      clearOfflineWorld();
      assert.equal(loadOfflineWorld(world.project, world.userId), null);
      assert.equal(data.get(cloudScopeKey(world)), saved);
    });
  });

  it("persists only the non-secret world descriptor", () => {
    withStorage((data) => {
      saveOfflineWorld({ ...world, invite: "private-capability" } as OfflineWorld);
      assert.deepEqual(JSON.parse(data.get("adse_offline_world_v1")!), world);
    });
  });
});

describe("stored SDK identity for local copies", () => {
  const config = { url: world.project, publishableKey: "unused-public-key" };
  const authKey = "adse-cloud-auth-example.supabase.co";

  it("reads only the persisted owner even when the offline session is expired", () => {
    withStorage((data) => {
      data.set(authKey, JSON.stringify({
        access_token: "test-access-token",
        refresh_token: "test-refresh-token",
        expires_at: 1,
        user: { id: world.userId, email: "private@example.com" },
      }));
      assert.equal(getStoredCloudUserId(config), world.userId);
      assert.equal(typeof getStoredCloudUserId(config), "string");
      assert.equal(getStoredCloudUserId({ ...config, url: "https://other.supabase.co" }), null);
    });
  });

  it("rejects absent, malformed, and incomplete sessions", () => {
    withStorage((data) => {
      assert.equal(getStoredCloudUserId(config), null);
      data.set(authKey, "broken-json");
      assert.equal(getStoredCloudUserId(config), null);
      data.set(authKey, JSON.stringify({ user: { id: world.userId } }));
      assert.equal(getStoredCloudUserId(config), null);
      data.set(authKey, JSON.stringify({
        user: { id: "not-a-user-id" }, access_token: "test", refresh_token: "test",
      }));
      assert.equal(getStoredCloudUserId(config), null);
    });
  });
});
