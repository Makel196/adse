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
  subscribeCloudAuth,
  signInCloud,
  signInDeviceCloud,
  signUpCloud,
  signOutCloud,
  getMyRoom,
  createCloudRoom,
  joinCloudRoom,
  rotateCloudInvite,
  makeRecoveryKeyCloud,
  recoverDeviceCloud,
  subscribeRoomPresence,
  type CloudConfig,
  type CloudRoom,
  type CloudUser,
  type CloudPresence,
} from "@/services/cloudService";
import { playSound } from "@/services/soundService";
import {
  createCloudEpoch,
  matchesCloudAuth,
  type CloudAuthKind,
} from "@/utils/cloudEpoch";

declare const __ADSE_SUPABASE_URL__: string;
declare const __ADSE_SUPABASE_PUBLISHABLE_KEY__: string;
export type RoomPresence = CloudPresence;
const emptyPresence = (): RoomPresence => ({
  connection: "connecting",
  partners: {
    adil: { status: "unknown", lastSeenAt: null },
    sevgi: { status: "unknown", lastSeenAt: null },
  },
});
interface CloudAccount {
  configured: boolean;
  config: CloudConfig | null;
  user: CloudUser | null;
  room: CloudRoom | null;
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
}
const CloudContext = createContext<CloudAccount | null>(null);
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
  const [config, setConfig] = useState<CloudConfig | null>(initialConfig);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [room, setRoom] = useState<CloudRoom | null>(null);
  const [presence, setPresence] = useState<RoomPresence>(emptyPresence);
  const [loading, setLoading] = useState(!!config);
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
  const acceptUser = useCallback((nextUser: CloudUser | null) => {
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
  }, []);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const expectedConfig = configRef.current;
    if (!configRef.current) {
      setUser(null);
      setRoom(null);
      setPresence(emptyPresence());
      setLoading(false);
      return;
    }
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
      roomRef.current = nextRoom;
      setRoom(nextRoom);
      if (!nextRoom) setPresence(emptyPresence());
    } catch (cause) {
      if (current === generation.current)
        setError(
          cause instanceof Error ? cause.message : "Ortak alan açılamadı.",
        );
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [acceptUser]);
  useEffect(() => {
    configRef.current = config;
    void refresh();
    if (!config) return;
    const unsubscribe = subscribeCloudAuth((nextUser) => {
      acceptUser(nextUser);
      void refresh();
    });
    return () => {
      generation.current += 1;
      operations.current += 1;
      accountEpoch.current.invalidate();
      unsubscribe();
    };
  }, [config, refresh, acceptUser]);
  useEffect(() => {
    if (!room || !user) {
      setPresence(emptyPresence());
      return;
    }
    let previousStatus: "online" | "offline" | "unknown" = "unknown";
    const other: PartnerId = room.partner === "adil" ? "sevgi" : "adil";
    return subscribeRoomPresence(
      room,
      (next) => {
        setPresence(next);
        const status = next.partners[other].status;
        if (previousStatus === "offline" && status === "online")
          playSound("partnerOnline");
        if (status !== "unknown") previousStatus = status;
      },
      () => setRemoteChange((n) => n + 1),
    );
  }, [room?.id, user?.id, config?.url]);
  const saveConfig = useCallback(async (next: CloudConfig) => {
    const normalized = configureCloud(next);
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
  }, []);
  const staleAction = () =>
    new Error("Hesap veya bağlantı değişti. Ortak alanı yeniden aç.");
  const signInDevice = useCallback(async (): Promise<CloudRoom | null> => {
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
    const action = ++operations.current;
    generation.current += 1;
    const expectedConfig = configRef.current;
    pendingAuth.current = { kind: "signout" };
    const current = () =>
      action === operations.current && expectedConfig === configRef.current;
    setLoading(true);
    setError(null);
    try {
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
  }, [acceptUser]);
  const createRoom = useCallback(
    async (partner: PartnerId, state: CoupleAppState) => {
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
        generation.current += 1;
        roomRef.current = result.room;
        setRoom(result.room);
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
    [],
  );
  const joinRoom = useCallback(async (token: string) => {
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
      generation.current += 1;
      roomRef.current = next;
      setRoom(next);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Davete katılınamadı.";
      if (current()) setError(message);
      throw new Error(message);
    } finally {
      if (current()) setLoading(false);
    }
  }, []);
  const rotateInvite = useCallback(async () => {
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
      generation.current += 1;
      roomRef.current = next;
      setRoom(next);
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
  }, []);
  return (
    <CloudContext.Provider
      value={{
        configured: !!config,
        config,
        user,
        room,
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
