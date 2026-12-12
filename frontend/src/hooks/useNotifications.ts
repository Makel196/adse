import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  fetchNotifications,
  activateNotificationDevice,
  deactivateNotificationDevice,
  getNotificationPushStatus,
  loadNotificationCache,
  markNotificationsRead,
  requestNotificationPush,
  registerNotificationPushToken,
  supportsNativeNotificationPush,
  isNotificationDeviceActive,
  setNotificationDeviceContext,
  resetNotificationDeviceBinding,
  saveNotificationCache,
  createNotificationStatusProbe,
} from "../services/notificationService";
import {
  createNotificationInbox,
  type AppNotification,
  type LocalReleaseInfo,
  type NotificationContext,
  type NotificationInboxState,
  isNotificationSetupPending,
  notificationRequestId,
} from "../utils/notifications";

interface NotificationOptions extends NotificationContext {
  onNew?: (items: AppNotification[]) => void;
}
const initialState: NotificationInboxState = {
  scopeKey: null, roomId: null, userId: null, items: [], loading: false, error: null, setupReady: false, setupPending: false,
};

export function useNotifications(options: NotificationOptions) {
  const [state, setState] = useState<NotificationInboxState>(initialState);
  const [open, setOpenState] = useState(false);
  const [requested, setRequested] = useState<{ identity: string; id: string } | null>(null);
  const requestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearRequestedNotification = useCallback(() => {
    if (requestTimer.current !== null) clearTimeout(requestTimer.current);
    requestTimer.current = null;
    setRequested(null);
  }, []);
  const setOpen = useCallback((value: boolean) => {
    if (!value) clearRequestedNotification();
    setOpenState(value);
  }, [clearRequestedNotification]);
  const [pushStatus, setPushStatus] = useState(getNotificationPushStatus);
  const [pushError, setPushError] = useState<string | null>(null);
  const current = useRef(options);
  current.current = options;
  const controller = useRef<ReturnType<typeof createNotificationInbox> | null>(null);
  if (!controller.current) controller.current = createNotificationInbox({
    fetch: fetchNotifications, markRead: markNotificationsRead,
    load: loadNotificationCache, save: saveNotificationCache, onChange: setState,
    onNew: (items) => current.current.onNew?.(items),
  });
  const contextIdentity = JSON.stringify([options.scopeKey, options.userId, options.roomId]);
  const previousScope = useRef(contextIdentity);
  const pushWaiter = useRef<{ resolve: (enabled: boolean) => void; timer: ReturnType<typeof setTimeout> } | null>(null);
  const lastRegistration = useRef<{ identity: string; key: string; bindingId: string } | null>(null);
  const deviceCleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishPushRequest = useCallback((enabled: boolean) => {
    const waiter = pushWaiter.current;
    pushWaiter.current = null;
    if (waiter) { clearTimeout(waiter.timer); waiter.resolve(enabled); }
  }, []);

  useLayoutEffect(() => {
    setNotificationDeviceContext(options);
    controller.current!.setContext(options);
    if (previousScope.current !== contextIdentity) {
      previousScope.current = contextIdentity;
      setOpen(false);
      setPushStatus(getNotificationPushStatus());
    }
  }, [options.scopeKey, options.roomId, options.userId, options.networkOnline, contextIdentity, setOpen]);

  useEffect(() => () => {
    if (requestTimer.current !== null) clearTimeout(requestTimer.current);
  }, []);

  const refresh = useCallback(() => controller.current!.refresh(), []);
  const markRead = useCallback((id: string) => controller.current!.markRead([id]), []);
  const markAllRead = useCallback(() => controller.current!.markRead(controller.current!.snapshot().items.filter((item) => !item.read).map((item) => item.id)), []);
  const addRelease = useCallback((info: LocalReleaseInfo) => controller.current!.addRelease(info), []);
  const enablePush = useCallback(() => new Promise<boolean>((resolve) => {
    finishPushRequest(false);
    const owner = current.current;
    const rejectRequest = (message: string, unavailable = false) => {
      setPushStatus(unavailable ? "unavailable" : "error");
      setPushError(message);
      resolve(false);
    };
    if (!supportsNativeNotificationPush()) return rejectRequest("Telefon bildirimlerini açmak için güncel Android paketini mevcut ADSE’nin üzerine kur.", true);
    if (!owner.scopeKey || !owner.roomId || !owner.userId) return rejectRequest("Telefon bildirimlerini açmadan önce kendi dünyana giriş yap.");
    if (!owner.networkOnline) return rejectRequest("Telefon bildirimlerini bağlamak için internete bağlan.");
    if (typeof document === "undefined" || document.visibilityState !== "visible") return rejectRequest("Bildirim iznini açmak için ADSE’ye geri dönüp yeniden dokun.");
    if (!/^[a-f0-9]{32}$/.test(document.documentElement.dataset.introToken ?? "")) return rejectRequest("Telefon bağlantısı henüz hazır değil. Birkaç saniye sonra yeniden dene.");
    setPushError(null);
    setPushStatus("checking");
    pushWaiter.current = { resolve, timer: setTimeout(() => {
      setPushStatus("error");
      setPushError("Telefon bildirimleri doğrulanamadı. Yeniden deneyebilirsin.");
      finishPushRequest(false);
    }, 30000) };
    // This call is synchronous with the UI click; Android checks the real gesture.
    if (!requestNotificationPush("enable")) {
      setPushStatus("error");
      setPushError("Bildirim izni ekranı açılamadı. ADSE’yi yeniden açıp tekrar dene.");
      finishPushRequest(false);
    }
  }), [finishPushRequest]);

  useEffect(() => {
    let alive = true;
    const owner = { scopeKey: options.scopeKey, userId: options.userId, roomId: options.roomId };
    const identity = JSON.stringify(owner);
    const ownsPage = () => alive && owner.scopeKey === current.current.scopeKey && owner.userId === current.current.userId && owner.roomId === current.current.roomId;
    let registrationTimer: ReturnType<typeof setTimeout> | null = null;
    let latestToken = "";
    let nativeGranted = false;
    const probe = createNotificationStatusProbe(() => {
      if (!ownsPage() || document.visibilityState !== "visible") return;
      setPushStatus("error");
      setPushError("Telefonun bildirim durumu alınamadı. Yeniden deneyebilir veya ADSE’yi yeniden açabilirsin.");
      finishPushRequest(false);
    });
    const clearRegistrationTimer = () => {
      if (registrationTimer !== null) clearTimeout(registrationTimer);
      registrationTimer = null;
    };
    const waitForRegistration = () => {
      if (registrationTimer !== null) return;
      registrationTimer = setTimeout(() => {
        registrationTimer = null;
        latestToken = "";
        if (!ownsPage()) return;
        setPushStatus("error");
        setPushError("Telefon bildirimleri doğrulanamadı. Yeniden deneyebilirsin.");
        finishPushRequest(false);
      }, 30000);
    };
    if (lastRegistration.current?.identity !== identity) lastRegistration.current = null;
    setPushStatus(getNotificationPushStatus());
    setPushError(null);
    const status = () => {
      if (!ownsPage()) return;
      if (!supportsNativeNotificationPush()) return;
      if (document.visibilityState !== "visible") { probe.cancel(); return; }
      if (owner.scopeKey && owner.userId && owner.roomId && isNotificationDeviceActive()) probe.request();
      else deactivateNotificationDevice();
    };
    const onStatus = (event: Event) => {
      if (!ownsPage() || !isNotificationDeviceActive()) return;
      const detail: unknown = (event as CustomEvent).detail;
      if (!detail || typeof detail !== "object") return;
      const value = detail as { status?: unknown; configured?: unknown };
      if (typeof value.configured !== "boolean" || !["setup-required", "permission-required", "denied", "granted"].includes(String(value.status))) return;
      probe.acknowledge();
      setPushError(null);
      nativeGranted = value.configured && value.status === "granted";
      if (!nativeGranted) {
        latestToken = "";
        resetNotificationDeviceBinding();
      }
      if (!value.configured || value.status === "setup-required") {
        clearRegistrationTimer();
        setPushStatus("setup-pending"); finishPushRequest(false);
      } else if (value.status === "denied") {
        clearRegistrationTimer();
        setPushStatus("denied"); finishPushRequest(false);
      } else if (value.status === "permission-required") {
        clearRegistrationTimer();
        setPushStatus("permission-required"); finishPushRequest(false);
      } else {
        setPushStatus("registering");
        waitForRegistration();
        requestNotificationPush("token");
      }
    };
    const onToken = (event: Event) => {
      if (!ownsPage() || !isNotificationDeviceActive() || !nativeGranted || !owner.scopeKey || !owner.userId || !owner.roomId) return;
      const detail: unknown = (event as CustomEvent).detail;
      if (!detail || typeof detail !== "object") return;
      const value = detail as { token?: unknown; deviceId?: unknown };
      if (typeof value.token !== "string" || typeof value.deviceId !== "string") return;
      const key = `${identity}|${value.deviceId}|${value.token}`;
      if (lastRegistration.current?.key === key && activateNotificationDevice(lastRegistration.current.bindingId)) {
        clearRegistrationTimer();
        setPushStatus("enabled"); finishPushRequest(true); return;
      }
      if (!current.current.networkOnline) {
        setPushStatus("error");
        setPushError("Telefon bildirimlerini bağlamak için internete bağlan.");
        finishPushRequest(false); return;
      }
      if (latestToken === key) return;
      latestToken = key;
      setPushStatus("registering");
      waitForRegistration();
      void registerNotificationPushToken({ userId: owner.userId, roomId: owner.roomId }, value.token, value.deviceId)
        .then((bindingId) => {
          if (!ownsPage() || !isNotificationDeviceActive() || latestToken !== key) return;
          if (!activateNotificationDevice(bindingId)) throw new Error("Bildirim bağlantısı değişti.");
          lastRegistration.current = { identity, key, bindingId };
          latestToken = "";
          clearRegistrationTimer();
          setPushStatus("enabled"); setPushError(null); finishPushRequest(true);
        }).catch((error) => {
          if (!ownsPage() || latestToken !== key) return;
          latestToken = "";
          clearRegistrationTimer();
          setPushStatus(isNotificationSetupPending(error) ? "setup-pending" : "error");
          setPushError(isNotificationSetupPending(error) ? "Telefon bildirimleri için kurulum henüz tamamlanmadı." : "Telefon bildirimleri şu an bağlanamadı. Yeniden dene.");
          finishPushRequest(false);
        });
    };
    const onVisible = () => { if (document.visibilityState === "visible") status(); else probe.cancel(); };
    if (supportsNativeNotificationPush()) {
      window.addEventListener("adse-intro-ready", status);
      window.addEventListener("adse-push-status", onStatus);
      window.addEventListener("adse-push-token", onToken);
      window.addEventListener("focus", onVisible);
      document.addEventListener("visibilitychange", onVisible);
    }
    const timer = setTimeout(status, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
      probe.cancel();
      clearRegistrationTimer();
      finishPushRequest(false);
      window.removeEventListener("adse-intro-ready", status);
      window.removeEventListener("adse-push-status", onStatus);
      window.removeEventListener("adse-push-token", onToken);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [options.scopeKey, options.roomId, options.userId, options.networkOnline, state.setupReady, finishPushRequest]);

  useEffect(() => {
    if (deviceCleanupTimer.current !== null) clearTimeout(deviceCleanupTimer.current);
    const owner = { ...options };
    return () => {
      // Cancelled by an immediate StrictMode setup; a real unmount still unbinds.
      deviceCleanupTimer.current = setTimeout(() => deactivateNotificationDevice(owner), 0);
    };
  }, [options.scopeKey, options.roomId, options.userId]);

  useEffect(() => {
    const visibleRefresh = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const openInbox = (event: Event) => {
      if (!current.current.scopeKey || !current.current.roomId || !current.current.userId) return;
      clearRequestedNotification();
      const id = notificationRequestId((event as CustomEvent).detail);
      if (id) {
        const scope = current.current;
        setRequested({ identity: JSON.stringify([scope.scopeKey, scope.userId, scope.roomId]), id });
        requestTimer.current = setTimeout(clearRequestedNotification, 30000);
      }
      setOpen(true);
      visibleRefresh();
    };
    visibleRefresh();
    const timer = window.setInterval(visibleRefresh, 15000);
    document.addEventListener("visibilitychange", visibleRefresh);
    window.addEventListener("focus", visibleRefresh);
    window.addEventListener("online", visibleRefresh);
    window.addEventListener("pageshow", visibleRefresh);
    window.addEventListener("adse-open-notifications", openInbox);
    window.addEventListener("adse-notifications-changed", visibleRefresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibleRefresh);
      window.removeEventListener("focus", visibleRefresh);
      window.removeEventListener("online", visibleRefresh);
      window.removeEventListener("pageshow", visibleRefresh);
      window.removeEventListener("adse-open-notifications", openInbox);
      window.removeEventListener("adse-notifications-changed", visibleRefresh);
      controller.current!.dispose();
    };
  }, [refresh, options.scopeKey, options.roomId, options.userId, options.networkOnline, clearRequestedNotification, setOpen]);

  // Never render a previous world's data during the render before the layout effect.
  const ready = !!options.scopeKey && !!options.roomId && !!options.userId && state.scopeKey === options.scopeKey && state.roomId === options.roomId && state.userId === options.userId;
  const items = ready ? state.items : [];
  return {
    items, unreadCount: items.filter((item) => !item.read).length,
    loading: ready && state.loading, error: ready ? state.error : null,
    open: ready && open, setOpen,
    requestedNotificationId: ready && requested?.identity === contextIdentity ? requested.id : null,
    clearRequestedNotification,
    refresh, markRead, markAllRead, addRelease, enablePush, pushStatus: ready ? pushStatus : getNotificationPushStatus(), pushError: ready ? pushError : null,
    setupReady: ready && state.setupReady, setupPending: ready && state.setupPending,
  };
}
