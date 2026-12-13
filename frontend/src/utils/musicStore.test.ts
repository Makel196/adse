import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildSync } from "esbuild";
import { createInitialAppState } from "../../../shared/constants/defaults";
import type { CoupleAppState, LoveNoteItem as LoveNote } from "../../../shared/types/domain";
import { mergeAppState } from "./mergeState";
import { parseMusic, serializeMusic, type MusicContent } from "./music";
import { MAX_POEM_LENGTH, parsePoem, serializePoem, type PoemContent } from "./poetry";
import type { AppNotification } from "./notifications";
import { activityIdeas, type ActivityDraft } from "./activityIdeas";

const source = buildSync({
  entryPoints: [fileURLToPath(new URL("../store/AppContext.tsx", import.meta.url))],
  tsconfig: fileURLToPath(new URL("../../tsconfig.json", import.meta.url)),
  bundle: true,
  write: false,
  format: "cjs",
  platform: "browser",
  external: [
    "react",
    "react/jsx-runtime",
    "@/services",
    "@/hooks/useAppUpdates",
    "@/hooks/useNotifications",
    "@/hooks/useWatchInvitations",
    "@/hooks/useCloudAccount",
    "@/services/cloudService",
    "@/services/soundService",
    "@/services/playerQuietService",
  ],
}).outputFiles[0].text;

interface StoreActions {
  addActivity(input: ActivityDraft): boolean;
  toggleActivityCompleted(id: string): void;
  deleteActivity(id: string): void;
  addMovie(input: { title: string; mediaType: "film"; genre: string; note: string }): void;
  setMovieStatus(id: string, status: "watched"): void;
  addSavingEntry(input: { amount: number; monthKey: string; note: string }): void;
  addLoveNote(text: string): void;
  addMusic(input: MusicContent): boolean;
  updateMusic(id: string, input: MusicContent): boolean;
  deleteMusic(id: string): void;
  updatePoem(id: string, input: PoemContent): boolean;
  deleteLoveNote(id: string): void;
  exportStateJson(): string;
  notifications: { items: AppNotification[]; unreadCount: number };
}

const draft: MusicContent = {
  title: "Bizim şarkımız",
  artist: "Bir sanatçı",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  note: "İlk dansımız",
};

function note(id: string, text: string): LoveNote {
  return { id, text, author: "adil", createdAt: "2026-01-01", updatedAt: 100 };
}

// Run the real provider's public callbacks with inert React effects and external
// services. Actions update stateRef synchronously, so no renderer is needed to
// inspect their exported state and actual persistence calls.
function setup(initial = createInitialAppState(), initialTime = 1_000, options: { quiet?: boolean; notificationItems?: AppNotification[] } = {}) {
  let now = initialTime;
  const saves: CoupleAppState[] = [];
  const sounds: string[] = [];
  const notificationItems = options.notificationItems ?? [];
  let onNew: ((items: AppNotification[]) => void) | undefined;
  let inviteItems: AppNotification[] = [];
  const react = {
    createContext: () => ({ Provider: {} }),
    useCallback: (callback: unknown) => callback,
    useEffect() {},
    useLayoutEffect() {},
    useMemo: (factory: () => unknown) => factory(),
    useRef: (current: unknown) => ({ current }),
    useState: (value: unknown) => [typeof value === "function" ? value() : value, () => {}],
  };
  const modules: Record<string, unknown> = {
    react,
    "react/jsx-runtime": { jsx: (_type: unknown, props: unknown) => props },
    "@/services": {
      loadStoredState: () => initial,
      loadStoredPartner: () => "sevgi",
      loadSyncConfig: () => ({ mode: "local" }),
      isSyncConfigured: () => false,
      createSyncQueue: () => async (work: () => Promise<unknown>) => work(),
      saveStoredState: (next: CoupleAppState) => saves.push(JSON.parse(JSON.stringify(next))),
    },
    "@/hooks/useAppUpdates": { useAppUpdates: () => ({}) },
    "@/hooks/useNotifications": { useNotifications: (input: { onNew?: typeof onNew }) => {
      onNew = input.onNew;
      return { items: notificationItems, unreadCount: notificationItems.filter(item => !item.read).length, refresh: async () => {}, markRead: async () => {}, addRelease() {}, setOpen() {} };
    } },
    "@/hooks/useWatchInvitations": { useWatchInvitations: (input: { items: AppNotification[] }) => {
      inviteItems = input.items;
      return { state: { open: false }, open() {}, accept: async () => {}, decline: async () => {}, dismiss() {}, retry() {} };
    } },
    "@/hooks/useCloudAccount": {
      useCloudAccount: () => ({
        loading: false,
        configured: false,
        user: null,
        room: null,
        config: null,
        offlineWorld: null,
        networkOnline: true,
      }),
    },
    "@/services/cloudService": {},
    "@/services/soundService": { playSound(cue: string) { sounds.push(cue); } },
    "@/services/playerQuietService": { isPlayerQuiet: () => options.quiet === true, usePlayerQuiet: () => options.quiet === true },
  };
  const module = { exports: {} };
  const scope = vm.createContext({
    module,
    exports: module.exports,
    require: (name: string) => {
      assert.ok(name in modules, `Unexpected provider dependency: ${name}`);
      return modules[name];
    },
    Date: class extends Date { static now() { return now; } },
    URL,
    window: { setTimeout: () => 1, clearTimeout() {} },
  });
  vm.runInContext(source, scope);
  const { AppProvider } = module.exports as {
    AppProvider(props: { children: null }): { value: StoreActions };
  };
  const actions = AppProvider({ children: null }).value;
  return {
    actions,
    saves,
    sounds,
    inviteItems: () => inviteItems,
    emitNotifications: (items: AppNotification[]) => onNew?.(items),
    state: () => JSON.parse(actions.exportStateJson()) as CoupleAppState,
    setTime: (time: number) => { now = time; },
  };
}

describe("shared plan and record dates", () => {
  it("records the phone's calendar day for all entries after local midnight in Türkiye", () => {
    const previous = process.env.TZ;
    try {
      process.env.TZ = "Europe/Istanbul";
      const { actions, state } = setup(createInitialAppState(), Date.parse("2026-12-31T21:01:00Z"));
      actions.addMovie({ title: "Film", mediaType: "film", genre: "", note: "" });
      actions.setMovieStatus(state().movies[0].id, "watched");
      actions.addSavingEntry({ amount: 100, monthKey: "2027-01", note: "" });
      actions.addActivity(activityIdeas.remote[0]);
      actions.toggleActivityCompleted(state().activities[0].id);
      actions.addLoveNote("İlk not");
      actions.addMusic(draft);
      const world = state();
      assert.equal(world.movies[0].watchedAt, "2027-01-01");
      assert.equal(world.savingEntries[0].createdAt, "2027-01-01");
      assert.equal(world.activities[0].completedAt, "2027-01-01");
      assert.deepEqual(world.loveNotes.map((note) => note.createdAt), ["2027-01-01", "2027-01-01"]);
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });

  it("ignores repeated taps and keeps a completion, removal and re-add newer than stale snapshots", () => {
    const { actions, saves, state, setTime } = setup();
    const idea = activityIdeas.remote[0];
    assert.equal(actions.addActivity(idea), true);
    assert.equal(actions.addActivity(idea), false);
    assert.equal(saves.length, 1);
    const added = state();
    setTime(50);
    actions.toggleActivityCompleted(added.activities[0].id);
    const completed = state();
    assert.ok(mergeAppState(added, completed).activities[0].completed);
    actions.deleteActivity(added.activities[0].id);
    const removed = state();
    assert.ok(mergeAppState(completed, removed).activities[0].deleted);
    assert.equal(actions.addActivity(idea), true);
    const restored = mergeAppState(removed, state()).activities;
    assert.equal(restored.length, 1);
    assert.ok(!restored[0].deleted && !restored[0].completed);
  });

  it("shares completion and undo with the other phone for a suggested card and a custom plan", () => {
    const first = setup();
    first.actions.addActivity(activityIdeas.together[0]);
    first.actions.addActivity({ title: "Kamp", description: "İki günlük kaçamak", category: "disarida" });
    const planned = first.state();
    for (const item of planned.activities) first.actions.toggleActivityCompleted(item.id);
    const done = mergeAppState(planned, first.state());
    assert.equal(done.activities.length, 2);
    assert.ok(done.activities.every((item) => item.completed && item.completedAt));
    const second = setup(done);
    for (const item of done.activities) second.actions.toggleActivityCompleted(item.id);
    const undone = mergeAppState(first.state(), second.state());
    assert.equal(undone.activities.length, 2);
    assert.ok(undone.activities.every((item) => !item.completed && !item.completedAt));
  });
});

describe("music store actions", () => {
  it("persists add, edit and delete through the actual provider while preserving notes and authorship", () => {
    const ordinary = note("ordinary", "Bugün de seni seviyorum.");
    const poem = note("poem", serializePoem({ title: "Akşam", poet: "Biz", body: "Yanımda sen\nDünyam aydınlık" }));
    const initial = { ...createInitialAppState(), loveNotes: [ordinary, poem] };
    const { actions, saves, state } = setup(initial);
    const originalKeys = Object.keys(state()).sort();

    assert.equal(actions.addMusic(draft), true);
    assert.equal(saves.length, 1);
    const added = state().loveNotes[0];
    assert.equal(added.author, "sevgi");
    assert.match(added.createdAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(parseMusic(added.text), draft);
    assert.deepEqual(Object.keys(state()).sort(), originalKeys);
    assert.deepEqual(state().loveNotes.slice(1), [ordinary, poem]);
    assert.deepEqual(saves[0], state());

    const edited = { ...draft, title: "Birlikte dinlediğimiz", note: "Yeni bir anı" };
    assert.equal(actions.updateMusic(added.id, edited), true);
    assert.equal(saves.length, 2);
    const updated = state().loveNotes[0];
    assert.deepEqual(parseMusic(updated.text), edited);
    assert.equal(updated.id, added.id);
    assert.equal(updated.author, added.author);
    assert.equal(updated.createdAt, added.createdAt);
    assert.ok(updated.updatedAt > added.updatedAt);

    actions.deleteMusic(added.id);
    assert.equal(saves.length, 3);
    const deleted = state().loveNotes[0];
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.author, added.author);
    assert.equal(deleted.createdAt, added.createdAt);
    assert.ok(deleted.updatedAt > updated.updatedAt);
    assert.deepEqual(state().loveNotes.slice(1), [ordinary, poem]);
    assert.deepEqual(saves[2], state());
  });

  it("rejects invalid additions and edits without persisting a mutation", () => {
    const existing = note("music-existing", serializeMusic(draft));
    const { actions, saves, state } = setup({ ...createInitialAppState(), loveNotes: [existing] });
    const before = state();
    for (const invalid of [
      { ...draft, title: "  " },
      { ...draft, url: "javascript:alert(1)" },
    ]) {
      assert.equal(actions.addMusic(invalid), false);
      assert.equal(actions.updateMusic(existing.id, invalid), false);
    }
    assert.equal(saves.length, 0);
    assert.deepEqual(state(), before);
  });

  it("cannot edit or delete ordinary notes, poems, absent IDs or deleted songs", () => {
    const initial = {
      ...createInitialAppState(),
      loveNotes: [
        note("ordinary", "Sadece bir not"),
        note("poem", serializePoem({ title: "", poet: "", body: "Bir dize" })),
        { ...note("deleted-song", serializeMusic(draft)), deleted: true },
      ],
    };
    const { actions, saves, state } = setup(initial);
    const before = state();
    for (const id of ["ordinary", "poem", "missing", "deleted-song"]) {
      assert.equal(actions.updateMusic(id, draft), false);
      actions.deleteMusic(id);
    }
    assert.equal(saves.length, 0);
    assert.deepEqual(state(), before);
  });

  it("keeps edits and tombstones newer than future-dated songs after clock rollback", () => {
    const existing = { ...note("future-song", serializeMusic(draft)), updatedAt: 4_000_000 };
    const initial = { ...createInitialAppState(), loveNotes: [existing], lastModifiedAt: 50_000 };
    const { actions, saves, state, setTime } = setup(initial, 10_000);

    assert.equal(actions.updateMusic(existing.id, { ...draft, note: "Düzenlendi" }), true);
    const edited = state();
    assert.ok(edited.loveNotes[0].updatedAt > existing.updatedAt);
    assert.ok(edited.lastModifiedAt > initial.lastModifiedAt);
    assert.equal(mergeAppState(edited, initial).loveNotes[0].text, edited.loveNotes[0].text);

    setTime(1_000);
    actions.deleteMusic(existing.id);
    const deleted = state();
    assert.equal(saves.length, 2);
    assert.ok(deleted.loveNotes[0].updatedAt > edited.loveNotes[0].updatedAt);
    assert.ok(deleted.lastModifiedAt > edited.lastModifiedAt);
    assert.equal(mergeAppState(deleted, initial).loveNotes[0].deleted, true);
    assert.equal(mergeAppState(initial, deleted).loveNotes[0].deleted, true);
  });
});

describe("quiet player notification presentation", () => {
  it("keeps inbox data and real writes while suppressing notification sound and automatic invitations", () => {
    const item: AppNotification = { id: "private-invite", kind: "activity", category: "watch", action: "invited", title: "Birlikte izleme daveti", body: "Katıl", actor: "adil", createdAt: 100, read: false, entityId: "invite" };
    const poem = note("poem", serializePoem({ title: "", body: "Bir dize", poet: "" }));
    const initial = { ...createInitialAppState(), loveNotes: [poem] };
    const quiet = setup(initial, 1000, { quiet: true, notificationItems: [item] });
    assert.equal(quiet.actions.notifications.items[0], item);
    assert.equal(quiet.actions.notifications.unreadCount, 1);
    assert.equal(quiet.inviteItems().length, 0);
    quiet.emitNotifications([item]);
    assert.equal(quiet.actions.updatePoem(poem.id, { title: "", body: "Yeni bir dize", poet: "" }), true);
    assert.equal(quiet.saves.length, 1, "quiet changes presentation, not saving or syncing world data");
    assert.equal(parsePoem(quiet.state().loveNotes[0].text)?.body, "Yeni bir dize");
    assert.deepEqual(quiet.sounds, []);
    assert.equal(quiet.actions.notifications.unreadCount, 1);

    const normal = setup(initial, 1000, { notificationItems: [item] });
    assert.deepEqual(normal.inviteItems(), [item]);
    normal.emitNotifications([item]);
    assert.deepEqual(normal.sounds, ["note"]);
  });
});

describe("poem store edits", () => {
  const content: PoemContent = { title: "Bir pencere", body: "Bir dize\n\nİkinci dize", poet: "Biz" };

  it("lets either partner edit shared poems while preserving authorship and original identity", () => {
    const first = note("first-poem", serializePoem(content));
    const second = { ...note("second-poem", serializePoem(content)), author: "sevgi" as const };
    const ordinary = note("ordinary", "Küçük bir not");
    const song = note("song", serializeMusic(draft));
    const { actions, saves, state } = setup({ ...createInitialAppState(), loveNotes: [first, second, ordinary, song] });
    const edited: PoemContent = { title: "İki pencere", body: 'Yeni dize\n\n"İyi ki biz"', poet: "İkimiz" };

    for (const original of [first, second]) {
      assert.equal(actions.updatePoem(original.id, edited), true);
      const updated = state().loveNotes.find((item) => item.id === original.id)!;
      assert.deepEqual(parsePoem(updated.text), edited);
      assert.equal(updated.id, original.id);
      assert.equal(updated.author, original.author);
      assert.equal(updated.createdAt, original.createdAt);
      assert.ok(updated.updatedAt > original.updatedAt);
    }
    assert.equal(saves.length, 2);
    assert.deepEqual(saves[1], state());
    assert.deepEqual(state().loveNotes.slice(2), [ordinary, song]);
  });

  it("rejects absent, deleted, malformed and non-poem records without persisting", () => {
    const initial = { ...createInitialAppState(), loveNotes: [
      note("ordinary", "Sadece bir not"),
      note("song", serializeMusic(draft)),
      note("malformed", "[şiir]\nbozuk"),
      { ...note("deleted-poem", serializePoem(content)), deleted: true },
    ] };
    const { actions, saves, state } = setup(initial);
    const before = state();
    for (const id of ["ordinary", "song", "malformed", "deleted-poem", "absent"])
      assert.equal(actions.updatePoem(id, content), false);
    assert.equal(saves.length, 0);
    assert.deepEqual(state(), before);
  });

  it("keeps invalid and unchanged drafts from writing or notifying again", () => {
    const existing = note("poem", serializePoem(content));
    const { actions, saves, sounds, state } = setup({ ...createInitialAppState(), loveNotes: [existing] });
    const before = state();
    for (const invalid of [
      { ...content, body: " \n " },
      { ...content, body: "x".repeat(MAX_POEM_LENGTH + 1) },
      { ...content, title: "x".repeat(81) },
      { ...content, poet: "x".repeat(81) },
    ]) assert.equal(actions.updatePoem(existing.id, invalid), false);
    const previousSounds = sounds.length;
    assert.equal(actions.updatePoem(existing.id, { ...content, title: ` ${content.title} `, body: content.body.replaceAll("\n", "\r\n") }), true);
    assert.equal(sounds.length, previousSounds);
    assert.equal(saves.length, 0);
    assert.deepEqual(state(), before);
  });

  it("keeps edits and later removal ahead of future-dated poems and stale snapshots after clock rollback", () => {
    const existing = { ...note("future-poem", serializePoem(content)), updatedAt: 4_000_000 };
    const initial = { ...createInitialAppState(), loveNotes: [existing], lastModifiedAt: 50_000 };
    const { actions, saves, state, setTime } = setup(initial, 10_000);
    assert.equal(actions.updatePoem(existing.id, { ...content, body: "Yeni dizeler" }), true);
    const edited = state();
    assert.ok(edited.loveNotes[0].updatedAt > existing.updatedAt);
    assert.ok(edited.lastModifiedAt > initial.lastModifiedAt);
    assert.equal(mergeAppState(initial, edited).loveNotes[0].text, edited.loveNotes[0].text);
    assert.equal(mergeAppState(edited, initial).loveNotes[0].text, edited.loveNotes[0].text);
    setTime(1_000);
    assert.equal(actions.updatePoem(existing.id, { ...content, body: "Bir sonraki dize" }), true);
    assert.ok(state().loveNotes[0].updatedAt > edited.loveNotes[0].updatedAt);
    assert.ok(state().lastModifiedAt > edited.lastModifiedAt);
    assert.equal(saves.length, 2);
    assert.equal(mergeAppState(edited, state()).loveNotes[0].text, state().loveNotes[0].text);
    const beforeRemoval = state();
    actions.deleteLoveNote(existing.id);
    const removed = state();
    assert.equal(saves.length, 3);
    assert.equal(removed.loveNotes[0].deleted, true);
    assert.ok(removed.loveNotes[0].updatedAt > beforeRemoval.loveNotes[0].updatedAt);
    assert.equal(mergeAppState(beforeRemoval, removed).loveNotes[0].deleted, true);
    assert.equal(mergeAppState(removed, beforeRemoval).loveNotes[0].deleted, true);
  });
});
