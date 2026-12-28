import React, {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CoupleAppState,
  ChallengeItem,
  FoodCategory,
  MoodType,
  MovieMediaType,
  MovieStatus,
  PartnerId,
  PlaceCategory,
  QuizRound,
  ReactionId,
  SavingCurrency,
} from "@shared/types";
import { APP_STATE_VERSION, createInitialAppState } from "@shared/constants";
import type { TabId } from "@/constants/navigation";
import { createId } from "@/utils/id";
import { currencyOf, withTargetAmount } from "@/utils/money";
import { reactToNote, stampWords } from "@/utils/reactions";
import { adjustChallenge, createStepRace, currentSeason, resetChallenge, resetScores, setManualSteps, shareSteps } from "@/utils/gameScores";
import { quizDraftError, REFLEX_WINDOW_MS } from "@/utils/miniGameRules";
import { planActivity, type ActivityDraft } from "@/utils/activityIdeas";
import { getTodayCalendarDate } from "@/utils/calendar";
import { parseAppStateBackup } from "@/utils/validateBackup";
import {
  mergeAppState,
  restoreAppState,
  updateRelationshipDate,
} from "@/utils/mergeState";
import {
  createSharedGist,
  createSyncQueue,
  decodeInvitePayload,
  isSyncConfigured,
  loadStoredPartner,
  loadStoredState,
  loadSyncConfig,
  saveStoredPartner,
  saveStoredState,
  saveSyncConfig,
  syncNow,
  type SyncConfig,
} from "@/services";
import { useAppUpdates } from "@/hooks/useAppUpdates";
import { useNotifications } from "@/hooks/useNotifications";
import { useWatchInvitations } from "@/hooks/useWatchInvitations";
import type { WatchInvitation } from "@/services/watchInviteService";
import { notificationHeading, type AppNotification } from "@/utils/notifications";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { subscribeRoomNotifications, syncCloudState } from "@/services/cloudService";
import { playSound, type SoundCue } from "@/services/soundService";
import { isPlayerQuiet, usePlayerQuiet } from "@/services/playerQuietService";
import { getPartners, normalizePartnerName } from "@/utils/partners";
import { isMusicText, serializeMusic, type MusicContent } from "@/utils/music";
import { createDemoState } from "@/utils/demoWorld";
import { parsePoem, serializePoem, type PoemContent } from "@/utils/poetry";
import {
  cloudOwner,
  cloudScopeKey,
  stateForCloudScope,
  type CloudStateScope,
} from "@/utils/cloudStateScope";

export type SyncStatus = "local" | "syncing" | "synced" | "error";

export interface ToastMessage {
  id: string;
  text: string;
  tone: "info" | "success" | "danger";
}
export interface NotificationDestination { id: string; category: string; entityId?: string; watchUrl?: string }
type ExploreShortcut = { category: "dates" | "notes"; entityId?: string };

interface AppContextValue {
  state: CoupleAppState;
  activePartner: PartnerId | null;
  activeTab: TabId;
  syncConfig: SyncConfig;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  syncSheetOpen: boolean;
  toast: ToastMessage | null;
  updates: ReturnType<typeof useAppUpdates>;
  notifications: ReturnType<typeof useNotifications>;
  notificationDestination: NotificationDestination | null;
  watchInvites: ReturnType<typeof useWatchInvitations>;
  openNotification: (notification: AppNotification) => void;
  setActivePartner: (partner: PartnerId) => void;
  setActiveTab: (tab: TabId, shortcut?: ExploreShortcut) => void;
  setSyncSheetOpen: (open: boolean) => void;
  notify: (text: string, tone?: ToastMessage["tone"], sound?: SoundCue) => void;
  updateRelationshipStartDate: (isoDate: string) => void;
  updatePartnerNames: (names: Partial<Record<PartnerId, string>>) => boolean;
  updateMood: (mood: MoodType, message: string) => void;
  sendMissYouPing: () => void;
  addMovie: (input: {
    title: string;
    mediaType: MovieMediaType;
    genre: string;
    note: string;
  }) => void;
  updateMovie: (id: string, input: {
    title: string;
    mediaType: MovieMediaType;
    genre: string;
    note: string;
  }) => boolean;
  setMovieStatus: (id: string, status: MovieStatus) => void;
  rateMovie: (id: string, rating: number) => void;
  deleteMovie: (id: string) => void;
  addSavingEntry: (input: {
    amount: number;
    currency: SavingCurrency;
    monthKey: string;
    note: string;
    goalId?: string;
  }) => void;
  deleteSavingEntry: (id: string) => void;
  setMonthlyTarget: (monthKey: string, amount: number, currency: SavingCurrency) => void;
  addSavingGoal: (input: {
    title: string;
    targetAmount: number;
    currency: SavingCurrency;
    icon: string;
    accent: string;
  }) => void;
  deleteSavingGoal: (id: string) => void;
  addChallenge: (input: {
    title: string;
    description: string;
    icon: string;
    targetScore: number;
  }) => void;
  incrementChallengeScore: (
    id: string,
    partner: PartnerId,
    delta: number,
  ) => void;
  deleteChallenge: (id: string) => void;
  resetGameScores: () => void;
  resetChallengeScore: (id: string) => void;
  startStepRace: (days: number | "today") => void;
  updateStepRace: (id: string, total: number | undefined, measuredAt: number) => void;
  setManualStepCount: (id: string, steps: number) => void;
  finishStepRace: (id: string) => void;
  recordReflexScore: (ms: number) => boolean;
  createQuizRound: (input: {
    question: string;
    options: string[];
    secretAnswer: string;
  }) => void;
  answerQuizRound: (id: string, guess: string) => boolean;
  addPlace: (input: {
    name: string;
    city: string;
    category: PlaceCategory;
    note: string;
  }) => void;
  togglePlaceVisited: (id: string) => void;
  deletePlace: (id: string) => void;
  addFood: (input: {
    name: string;
    placeName: string;
    category: FoodCategory;
    note: string;
  }) => void;
  toggleFoodTried: (id: string) => void;
  rateFood: (id: string, rating: number) => void;
  deleteFood: (id: string) => void;
  addActivity: (input: ActivityDraft) => boolean;
  toggleActivityCompleted: (id: string) => void;
  deleteActivity: (id: string) => void;
  addSpecialDate: (input: {
    title: string;
    date: string;
    repeatYearly: boolean;
    icon: string;
  }) => void;
  deleteSpecialDate: (id: string) => void;
  addLoveNote: (text: string) => void;
  updatePoem: (id: string, input: PoemContent) => boolean;
  reactToLoveNote: (id: string, reaction: ReactionId) => void;
  deleteLoveNote: (id: string) => void;
  addMusic: (input: MusicContent) => boolean;
  updateMusic: (id: string, input: MusicContent) => boolean;
  deleteMusic: (id: string) => void;
  updateSyncConfig: (next: SyncConfig) => Promise<void>;
  createGithubRoom: (token: string) => Promise<string | null>;
  triggerSync: (showToast?: boolean) => Promise<void>;
  importStateJson: (jsonText: string) => boolean;
  exportStateJson: () => string;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const playerQuiet = usePlayerQuiet();
  const cloud = useCloudAccount();
  const cloudRef = useRef(cloud);
  cloudRef.current = cloud;
  const scopeRef = useRef<CloudStateScope | null>(null);
  const scopeGeneration = useRef(0);
  const [state, setState] = useState<CoupleAppState>(() => {
    return restoreAppState(createInitialAppState(), cloud.demo ? createDemoState() : loadStoredState());
  });

  const [activePartner, setActivePartnerState] = useState<PartnerId | null>(
    () => cloud.demo ? "adil" : loadStoredPartner(),
  );
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() =>
    loadSyncConfig(),
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isSyncConfigured(syncConfig) ? "syncing" : "local",
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSheetOpen, setSyncSheetOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const updates = useAppUpdates();
  const [notificationDestination, setNotificationDestination] = useState<NotificationDestination | null>(null);

  const stateRef = useRef(state);
  const configRef = useRef(syncConfig);
  const syncQueueRef = useRef<ReturnType<typeof createSyncQueue> | null>(null);
  if (!syncQueueRef.current) syncQueueRef.current = createSyncQueue();
  const syncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const saveCurrentState = useCallback((next: CoupleAppState) => {
    if (cloudRef.current.demo) return;
    const scope = scopeRef.current;
    if (!scope) {
      saveStoredState(next);
      return;
    }
    try {
      window.localStorage.setItem(cloudScopeKey(scope), JSON.stringify(next));
    } catch {
      /* Keep the in-memory state usable. */
    }
  }, []);

  useLayoutEffect(() => {
    if (cloud.demo || cloud.loading) return;
    const nextScope: CloudStateScope | null = cloud.offlineWorld
      ? {
          project: cloud.offlineWorld.project,
          userId: cloud.offlineWorld.userId,
          roomId: cloud.offlineWorld.roomId,
        }
      : cloud.user && cloud.config
        ? {
            project: cloud.config.url,
            userId: cloud.user.id,
            roomId: cloud.room?.id ?? null,
          }
        : null;
    const previousScope = scopeRef.current;
    if (
      (nextScope ? cloudScopeKey(nextScope) : "local") ===
      (previousScope ? cloudScopeKey(previousScope) : "local")
    ) {
      saveCurrentState(stateRef.current);
      return;
    }
    scopeGeneration.current += 1;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    let scoped: CoupleAppState | null = null;
    let claimedOwner: string | null = null;
    try {
      claimedOwner = window.localStorage.getItem("adse_local_state_owner_v1");
      const raw = nextScope
        ? window.localStorage.getItem(cloudScopeKey(nextScope))
        : null;
      if (raw) scoped = parseAppStateBackup(raw);
    } catch {
      /* Old raw data is retained; a valid backup can still be imported. */
    }
    const next = stateForCloudScope({
      defaults: createInitialAppState(),
      legacy: loadStoredState(),
      scoped,
      previous: stateRef.current,
      previousScope,
      nextScope,
      claimedOwner,
    });
    scopeRef.current = nextScope;
    if (nextScope && !claimedOwner) {
      try {
        window.localStorage.setItem(
          "adse_local_state_owner_v1",
          cloudOwner(nextScope),
        );
      } catch {
        /* Storage may be unavailable. */
      }
    }
    stateRef.current = next;
    setState(next);
    saveCurrentState(next);
    setSyncStatus("local");
    setSyncError(null);
    setLastSyncedAt(null);
  }, [
    cloud.demo,
    cloud.user?.id,
    cloud.room?.id,
    cloud.config?.url,
    cloud.loading,
    cloud.offlineWorld?.project,
    cloud.offlineWorld?.userId,
    cloud.offlineWorld?.roomId,
    saveCurrentState,
  ]);

  const notify = useCallback(
    (text: string, tone: ToastMessage["tone"] = "info", sound?: SoundCue) => {
      if (isPlayerQuiet()) return;
      if (sound) playSound(sound);
      else if (tone === "danger") playSound("error");
      else if (tone === "success") playSound("success");
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: createId("toast"), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3000);
    },
    [],
  );

  const notificationUser = cloud.user?.id ?? cloud.offlineWorld?.userId ?? null;
  const notificationRoom = cloud.room?.id ?? cloud.offlineWorld?.roomId ?? null;
  const notificationProject = cloud.config?.url ?? cloud.offlineWorld?.project ?? null;
  const notificationScopeKey = notificationUser && notificationRoom && notificationProject
    ? JSON.stringify([notificationProject, notificationUser, notificationRoom]) : null;
  const onNewNotifications = useCallback((items: AppNotification[]) => {
    if (!items.length || isPlayerQuiet()) return;
    const partners = getPartners(stateRef.current);
    notify(items.length === 1 ? notificationHeading(items[0], { adil: partners.adil.name, sevgi: partners.sevgi.name }) : `${items.length} yeni bildirim var.`, "info", "note");
  }, [notify]);
  const notifications = useNotifications({
    scopeKey: notificationScopeKey, userId: notificationUser, roomId: notificationRoom,
    networkOnline: cloud.networkOnline !== false && !cloud.offlineWorld,
    onNew: onNewNotifications,
  });
  const acceptWatchInvitation = useCallback((invitation: WatchInvitation, notificationId: string) => {
    // Enter the existing room; this URL only prefills the form and never shares or plays it.
    notifications.setOpen(false);
    setNotificationDestination({ id: notificationId, category: "watch", entityId: invitation.id, watchUrl: invitation.source?.url ?? "" });
    setActiveTab("movies");
  }, [notifications.setOpen]);
  const watchInvites = useWatchInvitations({
    scope: cloud.user && cloud.room && cloud.config && !cloud.offlineWorld
      ? { project: cloud.config.url, userId: cloud.user.id, roomId: cloud.room.id } : null,
    partner: cloud.room?.partner ?? null, networkOnline: cloud.networkOnline !== false && !cloud.offlineWorld,
    items: playerQuiet ? [] : notifications.items, markRead: notifications.markRead, onAccept: acceptWatchInvitation,
  });
  useEffect(() => {
    if (!cloud.user || !cloud.room || !cloud.config || cloud.networkOnline === false || cloud.offlineWorld) return;
    return subscribeRoomNotifications(cloud.room.id, () => { void notifications.refresh(); });
  }, [notificationScopeKey, cloud.networkOnline, cloud.offlineWorld, notifications.refresh]);
  useEffect(() => {
    if (updates.hasUpdate && updates.remoteInfo) notifications.addRelease(updates.remoteInfo);
  }, [updates.hasUpdate, updates.remoteInfo?.buildId, notificationScopeKey, notifications.addRelease]);
  useEffect(() => { void notifications.refresh(); }, [cloud.remoteChange, notificationScopeKey, notifications.refresh]);
  useEffect(() => { setNotificationDestination(null); }, [notificationScopeKey]);
  const navigateToTab = useCallback((tab: TabId, shortcut?: ExploreShortcut) => {
    setNotificationDestination(tab === "explore" && shortcut
      ? { id: createId("shortcut"), ...shortcut }
      : null);
    setActiveTab(tab);
  }, []);
  const openNotification = useCallback((notification: AppNotification) => {
    void notifications.markRead(notification.id);
    notifications.setOpen(false);
    if (notification.kind === "release") updates.setDialogOpen(true);
    else if (notification.category === "watch" && notification.action === "invited") watchInvites.open(notification);
    else {
    setNotificationDestination({ id: notification.id, category: notification.category, entityId: notification.entityId });
      setActiveTab(notification.targetTab ?? "home");
    }
  }, [notifications.markRead, notifications.setOpen, updates.setDialogOpen, watchInvites.open]);
  useEffect(() => {
    const requested = notifications.requestedNotificationId;
    if (!requested) return;
    const item = notifications.items.find((candidate) => candidate.id === requested);
    if (!item) return;
    notifications.clearRequestedNotification();
    openNotification(item);
  }, [notifications.requestedNotificationId, notifications.items, notifications.clearRequestedNotification, openNotification]);

  const runSync = useCallback(
    async (explicitConfig?: SyncConfig, showToast = false) => {
      if (cloudRef.current.demo) return;
      const cfg = explicitConfig ?? configRef.current;
      const expectedScope = scopeGeneration.current;
      const expectedRoom = cloudRef.current.room?.id ?? null;
      const expectedUser = cloudRef.current.user?.id ?? null;
      await syncQueueRef.current!(async () => {
        const account = cloudRef.current;
        if (account.offlineWorld || account.networkOnline === false) {
          setSyncStatus("local");
          setSyncError(null);
          return;
        }
        if (
          expectedScope !== scopeGeneration.current ||
          expectedRoom !== (account.room?.id ?? null) ||
          expectedUser !== (account.user?.id ?? null)
        )
          return;
        const authenticatedCloud = !!account.user && !!account.room;
        if (
          !authenticatedCloud &&
          (account.configured || !isSyncConfigured(cfg))
        ) {
          setSyncStatus("local");
          return;
        }
        if (!authenticatedCloud && cfg !== configRef.current) return;
        setSyncStatus("syncing");
        setSyncError(null);
        try {
          const result = authenticatedCloud
            ? {
                mergedState: await syncCloudState(
                  stateRef.current,
                  () => stateRef.current,
                ),
                syncedAt: Date.now(),
              }
            : await syncNow(stateRef.current, cfg, () => stateRef.current);
          if (
            expectedScope !== scopeGeneration.current ||
            expectedRoom !== (cloudRef.current.room?.id ?? null) ||
            expectedUser !== (cloudRef.current.user?.id ?? null) ||
            (!authenticatedCloud && cfg !== configRef.current)
          )
            return;
          const mergedState = mergeAppState(
            stateRef.current,
            result.mergedState,
          );
          stateRef.current = mergedState;
          setState(mergedState);
          saveCurrentState(mergedState);
          setLastSyncedAt(result.syncedAt);
          setSyncStatus("synced");
          if (showToast) notify("Planlarımız güncellendi.", "success");
        } catch (err) {
          if (
            expectedScope !== scopeGeneration.current ||
            expectedRoom !== (cloudRef.current.room?.id ?? null) ||
            expectedUser !== (cloudRef.current.user?.id ?? null)
          )
            return;
          const message =
            err instanceof Error
              ? err.message
              : "Planlar şu an güncellenemedi.";
          setSyncStatus("error");
          setSyncError(message);
          if (showToast) notify(message, "danger");
        }
      });
    },
    [notify, saveCurrentState],
  );

  const mutateState = useCallback(
    (updater: (prev: CoupleAppState) => CoupleAppState) => {
      const prev = stateRef.current;
      const next = updater(prev);
      const stamped: CoupleAppState = {
        ...next,
        version: APP_STATE_VERSION,
        lastModifiedAt: Math.max(Date.now(), prev.lastModifiedAt + 1),
      };
      stateRef.current = stamped;
      setState(stamped);
      saveCurrentState(stamped);

      if (
        (cloudRef.current.user && cloudRef.current.room && !cloudRef.current.offlineWorld && cloudRef.current.networkOnline !== false) ||
        (!cloudRef.current.configured && isSyncConfigured(configRef.current))
      ) {
        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = window.setTimeout(() => void runSync(), 800);
      }
    },
    [runSync, saveCurrentState],
  );

  // URL hash ile gelen ortak oda davetini otomatik uygula
  useEffect(() => {
    if (cloudRef.current.configured) return;
    const invite = decodeInvitePayload(window.location.hash);
    if (!invite) return;
    const nextConfig: SyncConfig = { ...loadSyncConfig(), ...invite };
    configRef.current = nextConfig;
    setSyncConfig(nextConfig);
    saveSyncConfig(nextConfig);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
    notify("Ortak eşleşme bağlantısı yüklendi!", "success");
  }, [notify, runSync]);

  // Periyodik ve odak değişimi senkronizasyonu
  useEffect(() => {
    if (cloud.loading || cloud.offlineWorld || cloud.networkOnline === false) return;
    if (
      !(cloud.user && cloud.room) &&
      (cloud.configured || !isSyncConfigured(syncConfig))
    )
      return;
    void runSync(syncConfig, false);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runSync();
      }
    }, 15000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void runSync();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [
    syncConfig,
    runSync,
    cloud.user?.id,
    cloud.room?.id,
    cloud.loading,
    cloud.configured,
    cloud.offlineWorld?.roomId,
    cloud.networkOnline,
  ]);

  useEffect(() => {
    if (cloud.remoteChange && cloud.user && cloud.room && !cloud.loading && !cloud.offlineWorld && cloud.networkOnline !== false)
      void runSync();
  }, [
    cloud.remoteChange,
    cloud.user?.id,
    cloud.room?.id,
    cloud.loading,
    cloud.offlineWorld?.roomId,
    cloud.networkOnline,
    runSync,
  ]);

  useEffect(() => {
    const partner = cloud.room?.partner ?? cloud.offlineWorld?.partner;
    if (!partner) return;
    setActivePartnerState(partner);
    if (!cloudRef.current.demo) saveStoredPartner(partner);
  }, [cloud.room?.id, cloud.room?.partner, cloud.offlineWorld?.partner]);

  const setActivePartner = useCallback((partner: PartnerId) => {
    const selected = cloudRef.current.room?.partner ?? cloudRef.current.offlineWorld?.partner ?? partner;
    setActivePartnerState(selected);
    if (!cloudRef.current.demo) saveStoredPartner(selected);
    playSound("welcome");
  }, []);

  const currentPartner: PartnerId =
    cloud.room?.partner ?? cloud.offlineWorld?.partner ?? activePartner ?? "adil";

  const updateRelationshipStartDate = useCallback(
    (isoDate: string) => {
      try {
        mutateState((prev) => updateRelationshipDate(prev, isoDate));
        notify("Başlangıç tarihi güncellendi.", "success");
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : "Geçerli bir başlangıç tarihi seç.",
          "danger",
        );
      }
    },
    [mutateState, notify],
  );

  const updatePartnerNames = useCallback(
    (names: Partial<Record<PartnerId, string>>): boolean => {
      try {
        const normalized: Partial<Record<PartnerId, string>> = {};
        for (const partner of ["adil", "sevgi"] as const) {
          if (names[partner] !== undefined)
            normalized[partner] = normalizePartnerName(names[partner]!);
        }
        mutateState((prev) => {
          const partnerProfiles = {
            adil: prev.partnerProfiles?.adil ?? { name: "", updatedAt: 0 },
            sevgi: prev.partnerProfiles?.sevgi ?? { name: "", updatedAt: 0 },
          };
          for (const partner of ["adil", "sevgi"] as const) {
            const name = normalized[partner];
            if (name !== undefined && name !== partnerProfiles[partner].name) {
              partnerProfiles[partner] = {
                name,
                updatedAt: Math.max(Date.now(), prev.lastModifiedAt + 1, partnerProfiles[partner].updatedAt + 1),
              };
            }
          }
          return { ...prev, partnerProfiles };
        });
        notify("İsimleriniz güncellendi.", "success");
        return true;
      } catch (error) {
        notify(error instanceof Error ? error.message : "İsimleri kontrol et.", "danger");
        return false;
      }
    },
    [mutateState, notify],
  );

  const updateMood = useCallback(
    (mood: MoodType, message: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        partnerStatuses: {
          ...prev.partnerStatuses,
          [currentPartner]: {
            mood,
            message: message.trim(),
            updatedAt: now,
          },
        },
      }));
      notify("Ruh halin güncellendi!", "success", "heart");
    },
    [currentPartner, mutateState, notify],
  );

  const sendMissYouPing = useCallback(() => {
    const now = Date.now();
    const otherName = getPartners(stateRef.current)[currentPartner === "adil" ? "sevgi" : "adil"].name;
    mutateState((prev) => ({
      ...prev,
      partnerStatuses: {
        ...prev.partnerStatuses,
        [currentPartner]: {
          mood: "ozledim",
          message: `${otherName}, seni çok özledim! 💗`,
          updatedAt: now,
        },
      },
    }));
    notify(
      cloudRef.current.room ||
        (!cloudRef.current.configured && isSyncConfigured(configRef.current))
        ? "Özlemin ortak alana ekleniyor. 💗"
        : "Özlemin bu telefona kaydedildi. 💗",
      "success",
      "heart",
    );
  }, [currentPartner, mutateState, notify]);

  const addMovie = useCallback(
    (input: {
      title: string;
      mediaType: MovieMediaType;
      genre: string;
      note: string;
    }) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        movies: [
          {
            id: createId("mov"),
            title: input.title.trim(),
            mediaType: input.mediaType,
            genre: input.genre.trim() || "Genel",
            status: "watchlist",
            addedBy: currentPartner,
            note: input.note.trim(),
            ratings: {},
            updatedAt: now,
          },
          ...prev.movies,
        ],
      }));
      notify("İzleme listesine eklendi!", "success");
    },
    [currentPartner, mutateState, notify],
  );

  const updateMovie = useCallback((id: string, input: { title: string; mediaType: MovieMediaType; genre: string; note: string }): boolean => {
    const title = input.title.trim();
    if (!title) return false;
    if (!stateRef.current.movies.some((movie) => movie.id === id && !movie.deleted)) {
      notify("Bu film artık rafınızda değil.", "danger");
      return false;
    }
    mutateState((prev) => ({
      ...prev,
      movies: prev.movies.map((movie) => movie.id === id ? {
        ...movie, title, mediaType: input.mediaType, genre: input.genre.trim() || "Genel", note: input.note.trim(),
        updatedAt: Math.max(Date.now(), movie.updatedAt + 1),
      } : movie),
    }));
    notify("Film güncellendi.", "success");
    return true;
  }, [mutateState, notify]);

  const setMovieStatus = useCallback(
    (id: string, status: MovieStatus) => {
      const now = Date.now();
      const todayIso = getTodayCalendarDate(new Date(now));
      mutateState((prev) => ({
        ...prev,
        movies: prev.movies.map((m) =>
          m.id === id
            ? {
                ...m,
                status,
                watchedAt: status === "watched" ? todayIso : m.watchedAt,
                updatedAt: now,
              }
            : m,
        ),
      }));
    },
    [mutateState],
  );

  const rateMovie = useCallback(
    (id: string, rating: number) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        movies: prev.movies.map((m) =>
          m.id === id
            ? {
                ...m,
                ratings: { ...m.ratings, [currentPartner]: rating },
                updatedAt: now,
              }
            : m,
        ),
      }));
    },
    [currentPartner, mutateState],
  );

  const deleteMovie = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        movies: prev.movies.map((m) =>
          m.id === id ? { ...m, deleted: true, updatedAt: now } : m,
        ),
      }));
      notify("Kayıt kaldırıldı.");
    },
    [mutateState, notify],
  );

  const addSavingEntry = useCallback(
    (input: {
      amount: number;
      currency: SavingCurrency;
      monthKey: string;
      note: string;
      goalId?: string;
    }) => {
      if (!Number.isFinite(input.amount) || input.amount < 0.01) return;
      const now = Date.now();
      const goal = stateRef.current.savingGoals.find((item) => item.id === input.goalId);
      mutateState((prev) => ({
        ...prev,
        savingEntries: [
          {
            id: createId("sav"),
            amount: Math.round(input.amount * 100) / 100,
            ...(input.currency === "TRY" ? {} : { currency: input.currency }),
            monthKey: input.monthKey,
            addedBy: currentPartner,
            note: input.note.trim() || "Ortak birikim",
            goalId: goal && currencyOf(goal) === input.currency ? goal.id : undefined,
            createdAt: getTodayCalendarDate(new Date(now)),
            updatedAt: now,
          },
          ...prev.savingEntries,
        ],
      }));
      notify("Kumbaraya eklendi!", "success", "saving");
    },
    [currentPartner, mutateState, notify],
  );

  const deleteSavingEntry = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        savingEntries: prev.savingEntries.map((s) =>
          s.id === id ? { ...s, deleted: true, updatedAt: now } : s,
        ),
      }));
      notify("Birikim kaydı silindi.");
    },
    [mutateState, notify],
  );

  const setMonthlyTarget = useCallback(
    (monthKey: string, amount: number, currency: SavingCurrency) => {
      if (!Number.isFinite(amount) || amount < 0.01) return;
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        monthlyTargets: {
          ...prev.monthlyTargets,
          [monthKey]: withTargetAmount(prev.monthlyTargets[monthKey], monthKey, currency, Math.round(amount * 100) / 100, now),
        },
      }));
      notify("Aylık hedef güncellendi!", "success");
    },
    [mutateState, notify],
  );

  const addSavingGoal = useCallback(
    (input: {
      title: string;
      targetAmount: number;
      currency: SavingCurrency;
      icon: string;
      accent: string;
    }) => {
      if (!Number.isFinite(input.targetAmount) || input.targetAmount < 0.01) return;
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        savingGoals: [
          ...prev.savingGoals,
          {
            id: createId("goal"),
            title: input.title.trim(),
            targetAmount: Math.round(input.targetAmount * 100) / 100,
            ...(input.currency === "TRY" ? {} : { currency: input.currency }),
            icon: input.icon,
            accent: input.accent,
            updatedAt: now,
          },
        ],
      }));
      notify("Yeni ortak hedef eklendi!", "success");
    },
    [mutateState, notify],
  );

  const deleteSavingGoal = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        savingGoals: prev.savingGoals.map((g) =>
          g.id === id ? { ...g, deleted: true, updatedAt: now } : g,
        ),
      }));
      notify("Hedef silindi.");
    },
    [mutateState, notify],
  );

  const addChallenge = useCallback(
    (input: {
      title: string;
      description: string;
      icon: string;
      targetScore: number;
    }) => {
      if (!input.title.trim() || !Number.isSafeInteger(input.targetScore) || input.targetScore < 1 || input.targetScore > 1_000_000) return;
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        challenges: [
          {
            id: createId("chl"),
            title: input.title.trim(),
            description: input.description.trim(),
            icon: input.icon,
            scores: { adil: 0, sevgi: 0 },
            targetScore: input.targetScore,
            scoreResetAt: currentSeason(prev) || undefined,
            createdBy: currentPartner,
            updatedAt: now,
          },
          ...prev.challenges,
        ],
      }));
      notify("Yeni yarışma eklendi!", "success");
    },
    [currentPartner, mutateState, notify],
  );

  const editChallenge = useCallback((id: string, change: (item: ChallengeItem) => ChallengeItem) => {
    const current = stateRef.current.challenges.find(c => c.id === id);
    if (!current || current.deleted) return;
    const next = change(current);
    if (next === current) return;
    mutateState(prev => ({ ...prev, challenges: prev.challenges.map(item => item.id === id ? next : item) }));
  }, [mutateState]);

  const incrementChallengeScore = useCallback((id: string, partner: PartnerId, delta: number) => {
    editChallenge(id, item => adjustChallenge(item, partner, delta, Date.now()));
  }, [editChallenge]);

  const deleteChallenge = useCallback((id: string) => {
    editChallenge(id, item => ({
      ...item, deleted: true, updatedAt: Math.max(item.updatedAt + 1, Date.now()),
      stepRace: item.stepRace ? { ...item.stepRace, entries: {} } : undefined,
    }));
  }, [editChallenge]);

  const resetChallengeScore = useCallback((id: string) => {
    editChallenge(id, item => resetChallenge(item, Date.now()));
    notify("Bu yarışın puanları sıfırlandı.", "success");
  }, [editChallenge, notify]);

  const resetGameScores = useCallback(() => {
    mutateState(prev => resetScores(prev, currentPartner, Date.now()));
    notify("Yeni tur başladı. İkiniz de sıfırdasınız.", "success");
  }, [currentPartner, mutateState, notify]);

  const startStepRace = useCallback((days: number | "today") => {
    const item = createStepRace(stateRef.current, currentPartner, days, Date.now());
    if (!item) {
      notify(days === "today" ? "Bugünle çakışan bir adım yarışı var." : "Yeni yarış için mevcut yarışın bitmesini bekle.", "info");
      return;
    }
    mutateState(prev => ({ ...prev, challenges: [item, ...prev.challenges] }));
    notify("Yarış başladı. Sıra adımlarında.", "success");
  }, [currentPartner, mutateState, notify]);

  const updateStepRace = useCallback((id: string, total: number | undefined, measuredAt: number) => {
    editChallenge(id, item => shareSteps(item, currentPartner, total, measuredAt, Date.now()));
  }, [currentPartner, editChallenge]);

  const setManualStepCount = useCallback((id: string, steps: number) => {
    editChallenge(id, item => setManualSteps(item, currentPartner, steps, Date.now()));
    notify(steps ? "Elle eklediğin adımlar kaydedildi." : "Elle eklediğin adımlar kaldırıldı.", "success");
  }, [currentPartner, editChallenge, notify]);

  const finishStepRace = useCallback((id: string) => {
    const now = Date.now();
    editChallenge(id, item => {
      if (!item.stepRace || item.stepRace.closedAt) return item;
      return { ...item, updatedAt: Math.max(item.updatedAt + 1, now),
        stepRace: { ...item.stepRace, closedAt: Math.max(item.stepRace.startedAt, now) } };
    });
  }, [editChallenge]);

  const recordReflexScore = useCallback(
    (ms: number): boolean => {
      if (!Number.isInteger(ms) || ms < 80 || ms > REFLEX_WINDOW_MS) return false;
      const prevRec = stateRef.current.reflexRecords[currentPartner];
      const isNewRecord = !prevRec || ms < prevRec.bestMs;
      const now = Date.now();
      if (isNewRecord) {
        mutateState((prev) => ({
          ...prev,
          reflexRecords: {
            ...prev.reflexRecords,
            [currentPartner]: {
              partner: currentPartner,
              bestMs: ms,
              updatedAt: now,
            },
          },
          bonusPoints: {
            ...prev.bonusPoints,
            [currentPartner]: (prev.bonusPoints[currentPartner] ?? 0) + 3,
          },
        }));
        notify(
          `Yeni kişisel rekor: ${ms} ms! (+3 puan)`,
          "success",
          "celebrate",
        );
      }
      return isNewRecord;
    },
    [currentPartner, mutateState, notify],
  );

  const createQuizRound = useCallback(
    (input: { question: string; options: string[]; secretAnswer: string }) => {
      const now = Date.now();
      const pending = stateRef.current.quizRounds.filter(q => q.author === currentPartner && q.guessedAnswer === undefined);
      if (!input.options.includes(input.secretAnswer) || quizDraftError(input.question, input.options, pending)) return;
      const round: QuizRound = {
        id: createId("qz"),
        question: input.question.trim(),
        author: currentPartner,
        options: input.options,
        secretAnswer: input.secretAnswer,
        updatedAt: now,
      };
      mutateState((prev) => ({
        ...prev,
        quizRounds: [round, ...prev.quizRounds],
      }));
      notify("Sorun hazır. Şimdi tahmin sırası onda!", "success");
    },
    [currentPartner, mutateState, notify],
  );

  const answerQuizRound = useCallback(
    (id: string, guess: string): boolean => {
      const target = stateRef.current.quizRounds.find((q) => q.id === id);
      if (!target || target.author === currentPartner || target.guessedBy || target.guessedAnswer !== undefined ||
          !target.options.includes(guess)) return false;
      const isCorrect = target.secretAnswer === guess;
      const now = Math.max(Date.now(), target.updatedAt + 1);

      mutateState((prev) => ({
        ...prev,
        quizRounds: prev.quizRounds.map((q) =>
          q.id === id
            ? {
                ...q,
                guessedAnswer: guess,
                guessedBy: currentPartner,
                isCorrect,
                updatedAt: now,
              }
            : q,
        ),
        bonusPoints: isCorrect
          ? {
              ...prev.bonusPoints,
              [currentPartner]: (prev.bonusPoints[currentPartner] ?? 0) + 5,
            }
          : prev.bonusPoints,
      }));

      notify(
        isCorrect
          ? "Doğru bildin! +5 puan kazandın!"
          : "Bu sefer tutmadı, sürpriz cevap açıldı!",
        isCorrect ? "success" : "info",
        isCorrect ? "celebrate" : "turn",
      );
      return isCorrect;
    },
    [currentPartner, mutateState, notify],
  );

  const addPlace = useCallback(
    (input: {
      name: string;
      city: string;
      category: PlaceCategory;
      note: string;
    }) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        places: [
          {
            id: createId("plc"),
            name: input.name.trim(),
            city: input.city.trim(),
            category: input.category,
            visited: false,
            addedBy: currentPartner,
            note: input.note.trim(),
            updatedAt: now,
          },
          ...prev.places,
        ],
      }));
      notify("Gezilecek yer eklendi!", "success");
    },
    [currentPartner, mutateState, notify],
  );

  const togglePlaceVisited = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        places: prev.places.map((p) =>
          p.id === id ? { ...p, visited: !p.visited, updatedAt: now } : p,
        ),
      }));
    },
    [mutateState],
  );

  const deletePlace = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        places: prev.places.map((p) =>
          p.id === id ? { ...p, deleted: true, updatedAt: now } : p,
        ),
      }));
    },
    [mutateState],
  );

  const addFood = useCallback(
    (input: {
      name: string;
      placeName: string;
      category: FoodCategory;
      note: string;
    }) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        foods: [
          {
            id: createId("fod"),
            name: input.name.trim(),
            placeName: input.placeName.trim(),
            category: input.category,
            tried: false,
            addedBy: currentPartner,
            ratings: {},
            note: input.note.trim(),
            updatedAt: now,
          },
          ...prev.foods,
        ],
      }));
      notify("Lezzet listesine eklendi!", "success");
    },
    [currentPartner, mutateState, notify],
  );

  const toggleFoodTried = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        foods: prev.foods.map((f) =>
          f.id === id ? { ...f, tried: !f.tried, updatedAt: now } : f,
        ),
      }));
    },
    [mutateState],
  );

  const rateFood = useCallback(
    (id: string, rating: number) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        foods: prev.foods.map((f) =>
          f.id === id
            ? {
                ...f,
                ratings: { ...f.ratings, [currentPartner]: rating },
                updatedAt: now,
              }
            : f,
        ),
      }));
    },
    [currentPartner, mutateState],
  );

  const deleteFood = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        foods: prev.foods.map((f) =>
          f.id === id ? { ...f, deleted: true, updatedAt: now } : f,
        ),
      }));
    },
    [mutateState],
  );

  const addActivity = useCallback(
    (input: ActivityDraft) => {
      const current = stateRef.current.activities;
      const activities = planActivity(current, input, currentPartner, Date.now());
      if (current === activities) {
        notify(input.title.trim() ? "Bu fikir zaten listemizde." : "Fikrine bir isim ver.");
        return false;
      }
      mutateState((prev) => ({ ...prev, activities }));
      notify("Fikir ortak listemize eklendi.", "success");
      return true;
    },
    [currentPartner, mutateState, notify],
  );

  const toggleActivityCompleted = useCallback(
    (id: string) => {
      const now = Date.now();
      const todayIso = getTodayCalendarDate(new Date(now));
      mutateState((prev) => ({
        ...prev,
        activities: prev.activities.map((a) =>
          a.id === id
            ? {
                ...a,
                completed: !a.completed,
                completedAt: !a.completed ? todayIso : undefined,
                updatedAt: Math.max(now, a.updatedAt + 1),
              }
            : a,
        ),
      }));
    },
    [mutateState],
  );

  const deleteActivity = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        activities: prev.activities.map((a) =>
          a.id === id ? { ...a, deleted: true, updatedAt: Math.max(now, a.updatedAt + 1) } : a,
        ),
      }));
    },
    [mutateState],
  );

  const addSpecialDate = useCallback(
    (input: {
      title: string;
      date: string;
      repeatYearly: boolean;
      icon: string;
    }) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        specialDates: [
          ...prev.specialDates,
          {
            id: createId("spd"),
            title: input.title.trim(),
            date: input.date,
            repeatYearly: input.repeatYearly,
            icon: input.icon,
            updatedAt: now,
          },
        ],
      }));
      notify("Özel gün eklendi!", "success");
    },
    [mutateState, notify],
  );

  const deleteSpecialDate = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        specialDates: prev.specialDates.map((d) =>
          d.id === id ? { ...d, deleted: true, updatedAt: now } : d,
        ),
      }));
    },
    [mutateState],
  );

  const addLoveNote = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        loveNotes: [
          {
            id: createId("not"),
            author: currentPartner,
            text: clean,
            createdAt: getTodayCalendarDate(new Date(now)),
            updatedAt: now,
          },
          ...prev.loveNotes,
        ],
      }));
      notify("Not bırakıldı! 💗", "success", "note");
    },
    [currentPartner, mutateState, notify],
  );

  const updatePoem = useCallback((id: string, input: PoemContent): boolean => {
    const existing = stateRef.current.loveNotes.find((note) => note.id === id && !note.deleted);
    const poem = existing ? parsePoem(existing.text) : null;
    if (!existing || !poem) {
      notify("Bu şiir artık defterinizde değil.", "danger");
      return false;
    }
    let text: string;
    try { text = serializePoem(input); }
    catch (error) {
      notify(error instanceof Error ? error.message : "Şiir güncellenemedi.", "danger");
      return false;
    }
    if (text === serializePoem(poem)) return true;
    mutateState((prev) => ({
      ...prev,
      loveNotes: prev.loveNotes.map((note) => note.id === id ? {
        ...note, text, ...stampWords(Math.max(Date.now(), prev.lastModifiedAt + 1, note.updatedAt + 1), note),
      } : note),
    }));
    notify("Şiiriniz güncellendi.", "success", "note");
    return true;
  }, [mutateState, notify]);

  const reactToLoveNote = useCallback((id: string, reaction: ReactionId) => {
    mutateState((prev) => ({
      ...prev,
      loveNotes: prev.loveNotes.map((note) => note.id === id ? reactToNote(note, currentPartner, reaction, Date.now()) : note),
    }));
    playSound("heart");
  }, [currentPartner, mutateState]);

  const deleteLoveNote = useCallback(
    (id: string) => {
      const now = Date.now();
      mutateState((prev) => ({
        ...prev,
        loveNotes: prev.loveNotes.map((n) =>
          n.id === id ? { ...n, deleted: true, updatedAt: Math.max(now, prev.lastModifiedAt + 1, n.updatedAt + 1) } : n,
        ),
      }));
    },
    [mutateState],
  );

  const addMusic = useCallback((input: MusicContent): boolean => {
    let text: string;
    try { text = serializeMusic(input); }
    catch (error) {
      notify(error instanceof Error ? error.message : "Şarkı kaydedilemedi.", "danger");
      return false;
    }
    const now = Date.now();
    mutateState((prev) => ({
      ...prev,
      loveNotes: [{
        id: createId("music"), author: currentPartner, text,
        createdAt: getTodayCalendarDate(new Date(now)),
        updatedAt: Math.max(now, prev.lastModifiedAt + 1),
      }, ...prev.loveNotes],
    }));
    notify("Şarkı müziklerimize eklendi.", "success", "note");
    return true;
  }, [currentPartner, mutateState, notify]);

  const updateMusic = useCallback((id: string, input: MusicContent): boolean => {
    const existing = stateRef.current.loveNotes.find((note) => note.id === id && !note.deleted && isMusicText(note.text));
    if (!existing) {
      notify("Bu şarkı artık listede değil.", "danger");
      return false;
    }
    let text: string;
    try { text = serializeMusic(input); }
    catch (error) {
      notify(error instanceof Error ? error.message : "Şarkı güncellenemedi.", "danger");
      return false;
    }
    mutateState((prev) => ({
      ...prev,
      loveNotes: prev.loveNotes.map((note) => note.id === id ? {
        ...note, text, updatedAt: Math.max(Date.now(), prev.lastModifiedAt + 1, note.updatedAt + 1),
      } : note),
    }));
    notify("Şarkımız güncellendi.", "success", "note");
    return true;
  }, [mutateState, notify]);

  const deleteMusic = useCallback((id: string) => {
    const existing = stateRef.current.loveNotes.find((note) => note.id === id && !note.deleted && isMusicText(note.text));
    if (!existing) return;
    mutateState((prev) => ({
      ...prev,
      loveNotes: prev.loveNotes.map((note) => note.id === id ? {
        ...note, deleted: true, updatedAt: Math.max(Date.now(), prev.lastModifiedAt + 1, note.updatedAt + 1),
      } : note),
    }));
    notify("Şarkı müziklerimizden kaldırıldı.");
  }, [mutateState, notify]);

  const updateSyncConfig = useCallback(
    async (next: SyncConfig) => {
      configRef.current = next;
      setSyncConfig(next);
      saveSyncConfig(next);
      setLastSyncedAt(null);
      if (isSyncConfigured(next)) {
        await runSync(next, true);
      } else {
        setSyncStatus("local");
        setSyncError(null);
        notify("Yalnızca bu cihazda yerel mod aktif.");
      }
    },
    [notify, runSync],
  );

  const createGithubRoom = useCallback(
    async (token: string): Promise<string | null> => {
      try {
        setSyncStatus("syncing");
        const gistId = await createSharedGist(token, stateRef.current);
        const next: SyncConfig = {
          ...configRef.current,
          mode: "github",
          githubToken: token.trim(),
          githubGistId: gistId,
        };
        configRef.current = next;
        setSyncConfig(next);
        saveSyncConfig(next);
        setLastSyncedAt(null);
        await runSync(next);
        notify("Gizli ortak GitHub Gist odası oluşturuldu!", "success");
        return gistId;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gist oluşturulamadı";
        setSyncStatus("error");
        setSyncError(message);
        notify(message, "danger");
        return null;
      }
    },
    [notify, runSync],
  );

  const triggerSync = useCallback(
    async (showToast = true) => {
      await runSync(undefined, showToast);
    },
    [runSync],
  );

  const importStateJson = useCallback(
    (jsonText: string): boolean => {
      try {
        const parsed = parseAppStateBackup(jsonText);
        mutateState((prev) => mergeAppState(prev, parsed));
        notify("Yedek veriler mevcut verilerle birleştirildi!", "success");
        return true;
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Yedek okunamadı.",
          "danger",
        );
        return false;
      }
    },
    [mutateState, notify],
  );

  const exportStateJson = useCallback(() => {
    return JSON.stringify(stateRef.current, null, 2);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      activePartner: cloud.room?.partner ?? cloud.offlineWorld?.partner ?? activePartner,
      activeTab,
      syncConfig,
      syncStatus,
      lastSyncedAt,
      syncError,
      syncSheetOpen,
      toast,
      updates,
      notifications,
      notificationDestination,
      watchInvites,
      openNotification,
      setActivePartner,
      setActiveTab: navigateToTab,
      setSyncSheetOpen,
      notify,
      updateRelationshipStartDate,
      updatePartnerNames,
      updateMood,
      sendMissYouPing,
      addMovie,
      updateMovie,
      setMovieStatus,
      rateMovie,
      deleteMovie,
      addSavingEntry,
      deleteSavingEntry,
      setMonthlyTarget,
      addSavingGoal,
      deleteSavingGoal,
      addChallenge,
      incrementChallengeScore,
      deleteChallenge,
      resetGameScores, resetChallengeScore, startStepRace, updateStepRace, setManualStepCount, finishStepRace,
      recordReflexScore,
      createQuizRound,
      answerQuizRound,
      addPlace,
      togglePlaceVisited,
      deletePlace,
      addFood,
      toggleFoodTried,
      rateFood,
      deleteFood,
      addActivity,
      toggleActivityCompleted,
      deleteActivity,
      addSpecialDate,
      deleteSpecialDate,
      addLoveNote,
      updatePoem,
      reactToLoveNote,
      deleteLoveNote,
      addMusic,
      updateMusic,
      deleteMusic,
      updateSyncConfig,
      createGithubRoom,
      triggerSync,
      importStateJson,
      exportStateJson,
    }),
    [
      state,
      activePartner,
      cloud.room?.partner,
      cloud.offlineWorld?.partner,
      activeTab,
      syncConfig,
      syncStatus,
      lastSyncedAt,
      syncError,
      syncSheetOpen,
      toast,
      updates,
      notifications,
      notificationDestination,
      watchInvites,
      openNotification,
      navigateToTab,
      setActivePartner,
      notify,
      updateRelationshipStartDate,
      updatePartnerNames,
      updateMood,
      sendMissYouPing,
      addMovie,
      updateMovie,
      setMovieStatus,
      rateMovie,
      deleteMovie,
      addSavingEntry,
      deleteSavingEntry,
      setMonthlyTarget,
      addSavingGoal,
      deleteSavingGoal,
      addChallenge,
      incrementChallengeScore,
      deleteChallenge,
      resetGameScores, resetChallengeScore, startStepRace, updateStepRace, setManualStepCount, finishStepRace,
      recordReflexScore,
      createQuizRound,
      answerQuizRound,
      addPlace,
      togglePlaceVisited,
      deletePlace,
      addFood,
      toggleFoodTried,
      rateFood,
      deleteFood,
      addActivity,
      toggleActivityCompleted,
      deleteActivity,
      addSpecialDate,
      deleteSpecialDate,
      addLoveNote,
      updatePoem,
      reactToLoveNote,
      deleteLoveNote,
      addMusic,
      updateMusic,
      deleteMusic,
      updateSyncConfig,
      createGithubRoom,
      triggerSync,
      importStateJson,
      exportStateJson,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
