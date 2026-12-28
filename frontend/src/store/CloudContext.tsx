import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CoupleAppState, PartnerId } from "@shared/types";
import {
  configureCloud,
  getConfiguredCloud,
  getCloudUser,
  getStoredCloudUserId,
  subscribeCloudAuth,
  signInCloud,
  signInDeviceCloud,
  signUpCloud,
  signOutCloud,
  getMyRoom,
  createCloudRoom,
  joinCloudRoom,
  readCloudRoomState,
  rotateCloudInvite,
  makeRecoveryKeyCloud,
  recoverDeviceCloud,
  deleteAccountCloud,
  blockPartnerCloud,
  reportPartnerCloud,
  type PartnerReport,
  subscribeRoomPresence,
  type CloudConfig,
  type CloudRoom,
  type CloudUser,
  type CloudPresence,
} from "@/services/cloudService";
import { clearDeviceRecords } from "@/services/storageService";
import { playSound } from "@/services/soundService";
import { isPlayerQuiet } from "@/services/playerQuietService";
import { deactivateNotificationDevice, unregisterCurrentNotificationDevice } from "@/services/notificationService";
import {
  clearOfflineWorld,
  loadOfflineWorld,
  saveOfflineWorld,
  type OfflineWorld,
} from "@/services/offlineWorld";
import {
  createCloudEpoch,
  matchesCloudAuth,
  type CloudAuthKind,
} from "@/utils/cloudEpoch";
import { DEMO_REFUSAL, DEMO_USER, createDemoPresence, createDemoRoom } from "@/utils/demoWorld";
import { hasCloudRoomState, rememberCloudRoomState } from "@/utils/cloudStateScope";

declare const __ADSE_SUPABASE_URL__: string;
declare const __ADSE_SUPABASE_PUBLISHABLE_KEY__: string;
export type RoomPresence = CloudPresence;
const emptyPresence = (connection: CloudPresence["connection"] = "connecting"): RoomPresence => ({
  connection,
  partners: {
    adil: { status: "unknown", lastSeenAt: null },
    sevgi: { status: "unknown", lastSeenAt: null },
  },
});
interface CloudAccount {
  /** The example world: invented records in memory, no server and no stored records. */
  demo: boolean;
  openDemo: () => void;
  closeDemo: () => void;
  configured: boolean;
  config: CloudConfig | null;
  user: CloudUser | null;
  room: CloudRoom | null;
  offlineWorld: OfflineWorld | null;
  networkOnline: boolean;
  presence: RoomPresence;
  loading: boolean;
  error: string | null;
  remoteChange: number;
  saveConfig: (config: CloudConfig) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInDevice: () => Promise<CloudRoom | null>;
  signUp: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  createRoom: (partner: PartnerId, state: CoupleAppState) => Promise<string>;
  joinRoom: (inviteToken: string) => Promise<void>;
  rotateInvite: () => Promise<string>;
  makeRecoveryKey: () => Promise<string>;
  recoverDevice: (key: string) => Promise<void>;
  /** Removes the account and this device's records, then restarts the app. */
  deleteAccount: () => Promise<void>;
  blockPartner: () => Promise<void>;
  reportPartner: (report: PartnerReport) => Promise<void>;
}
const CloudContext = createContext<CloudAccount | null>(null);
async function refuseInDemo(): Promise<never> {
  throw new Error(DEMO_REFUSAL);
}
function demoAccount(networkOnline: boolean): Omit<CloudAccount, "openDemo" | "closeDemo"> {
  return {
    demo: true, configured: true, config: null, user: DEMO_USER, room: createDemoRoom(), offlineWorld: null,
    networkOnline, presence: createDemoPresence(), loading: false, error: null, remoteChange: 0,
    saveConfig: refuseInDemo, signIn: refuseInDemo, signInDevice: refuseInDemo, signUp: refuseInDemo,
    signOut: refuseInDemo, refresh: async () => {}, createRoom: refuseInDemo, joinRoom: refuseInDemo,
    rotateInvite: refuseInDemo, makeRecoveryKey: refuseInDemo, recoverDevice: refuseInDemo,
    deleteAccount: refuseInDemo, blockPartner: refuseInDemo, reportPartner: refuseInDemo,
  };
}
function isNetworkOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}
function requireNetwork(): void {
  if (!isNetworkOnline())
    throw new Error("Bu işlem için internet bağlantısı gerekiyor. Kayıtların bu telefonda duruyor.");
}
function initialConfig(): CloudConfig | null {
  const url =
    typeof __ADSE_SUPABASE_URL__ === "undefined" ? "" : __ADSE_SUPABASE_URL__;
  const key =
    typeof __ADSE_SUPABASE_PUBLISHABLE_KEY__ === "undefined"
      ? ""
      : __ADSE_SUPABASE_PUBLISHABLE_KEY__;
  if (url && key) {
    try {
      return configureCloud({ url, publishableKey: key });
    } catch {
      /* A valid stored development config is still usable. */
    }
  }
  return getConfiguredCloud();
}
export function CloudProvider({ children }: { children: ReactNode }) {
  const [demo, setDemo] = useState<ReturnType<typeof demoAccount> | null>(null);
  const openDemo = useCallback(() => setDemo(demoAccount(true)), []);
  const closeDemo = useCallback(() => setDemo(null), []);
  const [config, setConfig] = useState<CloudConfig | null>(initialConfig);
  const [networkOnline, setNetworkOnline] = useState(isNetworkOnline);
  const [offlineWorld, setOfflineWorld] = useState<OfflineWorld | null>(() =>
    !networkOnline && config
      ? loadOfflineWorld(config.url, getStoredCloudUserId(config))
      : null,
  );
  const [user, setUser] = useState<CloudUser | null>(null);
  const [room, setRoom] = useState<CloudRoom | null>(null);
  const [presence, setPresence] = useState<RoomPresence>(() =>
    emptyPresence(networkOnline ? "connecting" : "offline"),
  );
  const [loading, setLoading] = useState(!!config && networkOnline);
  const [error, setError] = useState<string | null>(null);
  const [remoteChange, setRemoteChange] = useState(0);
  const generation = useRef(0);
  const operations = useRef(0);
  const accountEpoch = useRef(createCloudEpoch());
  const pendingAuth = useRef<{
    kind: CloudAuthKind;
    email?: string;
  } | null>(null);
  const roomRef = useRef(room);
  roomRef.current = room;
  const userRef = useRef(user);
  userRef.current = user;
  const configRef = useRef(config);
  configRef.current = config;
  const offlineWorldRef = useRef(offlineWorld);
  offlineWorldRef.current = offlineWorld;
  const offlineAllowed = useRef(true);
  const invalidateOfflineWorld = useCallback(() => {
    offlineAllowed.current = false;
    clearOfflineWorld();
    offlineWorldRef.current = null;
    setOfflineWorld(null);
  }, []);
  const restoreOfflineWorld = useCallback(() => {
    const currentConfig = configRef.current;
    const cached = currentConfig && offlineAllowed.current
      ? loadOfflineWorld(currentConfig.url, getStoredCloudUserId(currentConfig))
      : null;
    offlineWorldRef.current = cached;
    setOfflineWorld(cached);
    roomRef.current = null;
    setRoom(null);
    setNetworkOnline(false);
    setPresence(emptyPresence("offline"));
    setLoading(false);
    setError(cached ? null : "İnternet bağlantın yok. Bu telefonda kayıtlı dünyanı açmak için önce bir kez internete bağlan.");
  }, []);
  const rememberVerifiedRoom = useCallback((verifiedRoom: CloudRoom) => {
    const currentConfig = configRef.current;
    const owner = userRef.current?.id;
    if (!currentConfig || !owner || !verifiedRoom.members.some(
      (member) => member.userId === owner && member.partner === verifiedRoom.partner,
    )) {
      invalidateOfflineWorld();
      return;
    }
    offlineAllowed.current = true;
    saveOfflineWorld({
      project: currentConfig.url,
      userId: owner,
      roomId: verifiedRoom.id,
      partner: verifiedRoom.partner,
      verifiedAt: Date.now(),
    });
    offlineWorldRef.current = null;
    setOfflineWorld(null);
  }, [invalidateOfflineWorld]);
  const acceptUser = useCallback((nextUser: CloudUser | null) => {
    const previousUserId = userRef.current?.id ?? offlineWorldRef.current?.userId;
    if (previousUserId && previousUserId !== nextUser?.id)
      invalidateOfflineWorld();
    if (accountEpoch.current.observe(nextUser?.id ?? null)) {
      const expected = pendingAuth.current
        ? matchesCloudAuth(
            pendingAuth.current.kind,
            nextUser,
            pendingAuth.current.email,
          )
        : false;
      if (!expected) operations.current += 1;
      roomRef.current = null;
      setRoom(null);
      setPresence(emptyPresence());
    }
    userRef.current = nextUser;
    setUser(nextUser);
  }, [invalidateOfflineWorld]);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const expectedConfig = configRef.current;
    if (!configRef.current) {
      invalidateOfflineWorld();
      setUser(null);
      setRoom(null);
      setPresence(emptyPresence());
      setLoading(false);
      return;
    }
    if (!isNetworkOnline()) {
      restoreOfflineWorld();
      return;
    }
    setNetworkOnline(true);
    setLoading(true);
    setError(null);
    try {
      const nextUser = await getCloudUser();
      if (
        current !== generation.current ||
        expectedConfig !== configRef.current
      )
        return;
      acceptUser(nextUser);
      const owner = accountEpoch.current.capture();
      const nextRoom = nextUser ? await getMyRoom() : null;
      if (
        current !== generation.current ||
        expectedConfig !== configRef.current ||
        !accountEpoch.current.current(owner)
      )
        return;
      if (nextRoom && nextUser && expectedConfig) {
        const scope = { project: expectedConfig.url, userId: nextUser.id, roomId: nextRoom.id };
        if (!hasCloudRoomState(scope)) {
          const initial = await readCloudRoomState(nextRoom.id);
          if (current !== generation.current || expectedConfig !== configRef.current ||
              !accountEpoch.current.current(owner)) return;
          rememberCloudRoomState(scope, initial);
        }
      }
      roomRef.current = nextRoom;
      setRoom(nextRoom);
      if (nextRoom) rememberVerifiedRoom(nextRoom);
      else {
        invalidateOfflineWorld();
        setPresence(emptyPresence());
      }
    } catch (cause) {
      if (current === generation.current) {
        if (!isNetworkOnline()) {
          restoreOfflineWorld();
          return;
        }
        invalidateOfflineWorld();
        roomRef.current = null;
        setRoom(null);
        setPresence(emptyPresence("error"));
        setError(
          cause instanceof Error ? cause.message : "Ortak alan açılamadı.",
        );
      }
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [acceptUser, invalidateOfflineWorld, rememberVerifiedRoom, restoreOfflineWorld]);
  useEffect(() => {
    configRef.current = config;
    void refresh();
  }, [config, refresh]);
  useEffect(() => {
    if (!config || !networkOnline) return;
    const unsubscribe = subscribeCloudAuth((nextUser, event) => {
      if (event === "SIGNED_OUT") invalidateOfflineWorld();
      if (!isNetworkOnline()) {
        // An expired token can emit INITIAL_SESSION(null) while the SDK retains it offline.
        if (event !== "INITIAL_SESSION" || nextUser) acceptUser(nextUser);
        restoreOfflineWorld();
        return;
      }
      acceptUser(nextUser);
      void refresh();
    });
    return () => {
      generation.current += 1;
      operations.current += 1;
      accountEpoch.current.invalidate();
      unsubscribe();
    };
  }, [config, networkOnline, refresh, acceptUser, invalidateOfflineWorld, restoreOfflineWorld]);
  useEffect(() => {
    const offline = () => {
      generation.current += 1;
      operations.current += 1;
      restoreOfflineWorld();
    };
    const online = () => {
      setNetworkOnline(true);
      void refresh();
    };
    const storageChanged = () => {
      const selected = offlineWorldRef.current;
      const currentConfig = configRef.current;
      if (!selected || !currentConfig ||
        getStoredCloudUserId(currentConfig) === selected.userId) return;
      generation.current += 1;
      operations.current += 1;
      invalidateOfflineWorld();
      userRef.current = null;
      setUser(null);
      roomRef.current = null;
      setRoom(null);
      setPresence(emptyPresence("offline"));
      setLoading(false);
      setError("Bu cihazın oturumu değişti. Dünyana yeniden bağlan.");
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    window.addEventListener("storage", storageChanged);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      window.removeEventListener("storage", storageChanged);
    };
  }, [restoreOfflineWorld, refresh, invalidateOfflineWorld]);
  useEffect(() => {
    if (!room || !user || !networkOnline || offlineWorld) {
      setPresence(emptyPresence(!networkOnline || offlineWorld ? "offline" : "connecting"));
      return;
    }
    let previousStatus: "online" | "offline" | "unknown" = "unknown";
    const other: PartnerId = room.partner === "adil" ? "sevgi" : "adil";
    return subscribeRoomPresence(
      room,
      (next) => {
        if (!isNetworkOnline() || offlineWorldRef.current) return;
        setPresence(next);
        const status = next.partners[other].status;
        if (previousStatus === "offline" && status === "online")
          if (!isPlayerQuiet()) playSound("partnerOnline");
        if (status !== "unknown") previousStatus = status;
      },
      () => setRemoteChange((n) => n + 1),
    );
  }, [room?.id, user?.id, config?.url, networkOnline, offlineWorld]);
  const saveConfig = useCallback(async (next: CloudConfig) => {
    const normalized = configureCloud(next);
    invalidateOfflineWorld();
    generation.current += 1;
    operations.current += 1;
    accountEpoch.current.invalidate();
    accountEpoch.current.observe(null);
    pendingAuth.current = null;
    roomRef.current = null;
    userRef.current = null;
    setRoom(null);
    setUser(null);
    setPresence(emptyPresence());
    setError(null);
    setLoading(true);
    configRef.current = normalized;
    setConfig(normalized);
  }, [invalidateOfflineWorld]);
  const staleAction = () =>
    new Error("Hesap veya bağlantı değişti. Ortak alanı yeniden aç.");
  const signInDevice = useCallback(async (): Promise<CloudRoom | null> => {
    requireNetwork();
    const action = ++operations.current;
    generation.current += 1;
    const expectedConfig = configRef.current;
    pendingAuth.current = { kind: "device" };
    const current = () =>
      action === operations.current && expectedConfig === configRef.current;
    setLoading(true);
    setError(null);
    try {
      await signInDeviceCloud();
      if (!current()) throw staleAction();
      await refresh();
      if (!current()) throw staleAction();
      return roomRef.current;
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Cihaz bağlanamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) {
        pendingAuth.current = null;
        setLoading(false);
      }
    }
  }, [refresh]);
  const signIn = useCallback(
    async (email: string, password: string) => {
      requireNetwork();
      const action = ++operations.current;
      generation.current += 1;
      const expectedConfig = configRef.current;
      pendingAuth.current = {
        kind: "signin",
        email: email.trim().toLowerCase(),
      };
      const current = () =>
        action === operations.current && expectedConfig === configRef.current;
      setLoading(true);
      setError(null);
      try {
        await signInCloud(email, password);
        if (!current()) throw staleAction();
        await refresh();
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : "Giriş yapılamadı.";
        if (current()) setError(message);
        throw new Error(message);
      } finally {
        if (current()) {
          pendingAuth.current = null;
          setLoading(false);
        }
      }
    },
    [refresh],
  );
  const signUp = useCallback(
    async (email: string, password: string) => {
      requireNetwork();
      const action = ++operations.current;
      generation.current += 1;
      const expectedConfig = configRef.current;
      pendingAuth.current = {
        kind: "signup",
        email: email.trim().toLowerCase(),
      };
      const current = () =>
        action === operations.current && expectedConfig === configRef.current;
      setLoading(true);
      setError(null);
      try {
        const result = await signUpCloud(email, password);
        if (!current()) throw staleAction();
        if (!result.confirmationRequired) await refresh();
        return result.confirmationRequired;
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : "Hesap açılamadı.";
        if (current()) setError(message);
        throw new Error(message);
      } finally {
        if (current()) {
          pendingAuth.current = null;
          setLoading(false);
        }
      }
    },
    [refresh],
  );
  const signOut = useCallback(async () => {
    // Local filtering stops immediately, including when logout happens offline.
    deactivateNotificationDevice();
    const pushScope = userRef.current && roomRef.current
      ? { userId: userRef.current.id, roomId: roomRef.current.id } : null;
    invalidateOfflineWorld();
    const action = ++operations.current;
    generation.current += 1;
    const expectedConfig = configRef.current;
    pendingAuth.current = { kind: "signout" };
    const current = () =>
      action === operations.current && expectedConfig === configRef.current;
    setLoading(true);
    setError(null);
    try {
      if (pushScope && isNetworkOnline()) {
        let pushTimer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            unregisterCurrentNotificationDevice(pushScope),
            new Promise<void>((resolve) => { pushTimer = setTimeout(resolve, 3000); }),
          ]);
        } catch { /* The native binding remains disabled if network cleanup fails. */ }
        finally { if (pushTimer !== undefined) clearTimeout(pushTimer); }
      }
      if (!current()) throw staleAction();
      await signOutCloud();
      if (!current()) throw staleAction();
      generation.current += 1;
      acceptUser(null);
      roomRef.current = null;
      setRoom(null);
      setPresence(emptyPresence());
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Çıkış yapılamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) {
        pendingAuth.current = null;
        setLoading(false);
      }
    }
  }, [acceptUser, invalidateOfflineWorld]);
  const createRoom = useCallback(
    async (partner: PartnerId, state: CoupleAppState) => {
      requireNetwork();
      const action = ++operations.current;
      generation.current += 1;
      const owner = accountEpoch.current.capture();
      const expectedConfig = configRef.current;
      const current = () =>
        action === operations.current &&
        expectedConfig === configRef.current &&
        accountEpoch.current.current(owner);
      setLoading(true);
      setError(null);
      try {
        const result = await createCloudRoom(partner, state);
        if (!current()) throw staleAction();
        if (!expectedConfig || !owner.userId) throw staleAction();
        rememberCloudRoomState(
          { project: expectedConfig.url, userId: owner.userId, roomId: result.room.id },
          state,
        );
        generation.current += 1;
        roomRef.current = result.room;
        setRoom(result.room);
        rememberVerifiedRoom(result.room);
        return result.inviteToken;
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : "Ortak alan oluşturulamadı.";
        if (current()) setError(message);
        throw new Error(message);
      } finally {
        if (current()) setLoading(false);
      }
    },
    [rememberVerifiedRoom],
  );
  const joinRoom = useCallback(async (token: string) => {
    requireNetwork();
    const action = ++operations.current;
    generation.current += 1;
    const owner = accountEpoch.current.capture();
    const expectedConfig = configRef.current;
    const current = () =>
      action === operations.current &&
      expectedConfig === configRef.current &&
      accountEpoch.current.current(owner);
    setLoading(true);
    setError(null);
    try {
      const next = await joinCloudRoom(token);
      if (!current()) throw staleAction();
      const initial = await readCloudRoomState(next.id);
      if (!current() || !expectedConfig || !owner.userId) throw staleAction();
      rememberCloudRoomState(
        { project: expectedConfig.url, userId: owner.userId, roomId: next.id }, initial,
      );
      generation.current += 1;
      roomRef.current = next;
      setRoom(next);
      rememberVerifiedRoom(next);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Davete katılınamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) setLoading(false);
    }
  }, [rememberVerifiedRoom]);
  const rotateInvite = useCallback(async () => {
    requireNetwork();
    const action = ++operations.current;
    generation.current += 1;
    const owner = accountEpoch.current.capture();
    const expectedConfig = configRef.current;
    const current = () =>
      action === operations.current &&
      expectedConfig === configRef.current &&
      accountEpoch.current.current(owner);
    setLoading(true);
    setError(null);
    try {
      const token = await rotateCloudInvite();
      if (!current()) throw staleAction();
      return token;
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Davet oluşturulamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) setLoading(false);
    }
  }, []);
  const makeRecoveryKey = useCallback(async () => {
    requireNetwork();
    const action = ++operations.current;
    generation.current += 1;
    const owner = accountEpoch.current.capture();
    const expectedConfig = configRef.current;
    const current = () =>
      action === operations.current &&
      expectedConfig === configRef.current &&
      accountEpoch.current.current(owner);
    setLoading(true);
    setError(null);
    try {
      const key = await makeRecoveryKeyCloud();
      if (!current()) throw staleAction();
      return key;
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Giriş anahtarı oluşturulamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) setLoading(false);
    }
  }, []);
  const recoverDevice = useCallback(async (key: string) => {
    requireNetwork();
    const action = ++operations.current;
    generation.current += 1;
    const owner = accountEpoch.current.capture();
    const expectedConfig = configRef.current;
    const current = () =>
      action === operations.current &&
      expectedConfig === configRef.current &&
      accountEpoch.current.current(owner);
    setLoading(true);
    setError(null);
    try {
      const next = await recoverDeviceCloud(key);
      if (!current()) throw staleAction();
      const initial = await readCloudRoomState(next.id);
      if (!current() || !expectedConfig || !owner.userId) throw staleAction();
      rememberCloudRoomState(
        { project: expectedConfig.url, userId: owner.userId, roomId: next.id }, initial,
      );
      generation.current += 1;
      roomRef.current = next;
      setRoom(next);
      rememberVerifiedRoom(next);
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Bu cihaz ortak alanına bağlanamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) setLoading(false);
    }
  }, [rememberVerifiedRoom]);
  const blockPartner = useCallback(async () => {
    requireNetwork();
    const room = roomRef.current;
    if (!room) throw staleAction();
    const action = ++operations.current;
    generation.current += 1;
    const owner = accountEpoch.current.capture();
    const expectedConfig = configRef.current;
    const current = () =>
      action === operations.current &&
      expectedConfig === configRef.current &&
      accountEpoch.current.current(owner);
    const next = await blockPartnerCloud(room.id);
    if (!current()) throw staleAction();
    try {
      const initial = await readCloudRoomState(next.id);
      if (!current() || !expectedConfig || !owner.userId) throw staleAction();
      rememberCloudRoomState(
        { project: expectedConfig.url, userId: owner.userId, roomId: next.id }, initial,
      );
      generation.current += 1;
      roomRef.current = next;
      setRoom(next);
      rememberVerifiedRoom(next);
    } catch {
      // The block itself is done; opening the new world follows the normal retry path.
      if (current()) await refresh();
    }
  }, [refresh, rememberVerifiedRoom]);
  const reportPartner = useCallback(async (report: PartnerReport) => {
    requireNetwork();
    const room = roomRef.current;
    if (!room) throw staleAction();
    await reportPartnerCloud(room.id, report);
  }, []);
  const deleteAccount = useCallback(async () => {
    requireNetwork();
    await deleteAccountCloud(roomRef.current?.id ?? null);
    // Nothing below may hide that the account is gone.
    deactivateNotificationDevice();
    operations.current += 1;
    generation.current += 1;
    pendingAuth.current = { kind: "signout" };
    try { await signOutCloud(); } catch { /* The session no longer has an account. */ }
    invalidateOfflineWorld();
    clearDeviceRecords();
    window.location.reload();
  }, [invalidateOfflineWorld]);
  return (
    <CloudContext.Provider
      value={demo ? { ...demo, networkOnline, openDemo, closeDemo } : {
        demo: false,
        openDemo,
        closeDemo,
        configured: !!config,
        config,
        user,
        room,
        offlineWorld,
        networkOnline,
        presence,
        loading,
        error,
        remoteChange,
        saveConfig,
        signIn,
        signInDevice,
        signUp,
        signOut,
        refresh,
        createRoom,
        joinRoom,
        rotateInvite,
        makeRecoveryKey,
        recoverDevice,
        deleteAccount,
        blockPartner,
        reportPartner,
      }}
    >
      {children}
    </CloudContext.Provider>
  );
}
export function useCloudAccount(): CloudAccount {
  const account = useContext(CloudContext);
  if (!account)
    throw new Error(
      "useCloudAccount yalnızca CloudProvider içinde kullanılabilir.",
    );
  return account;
}
