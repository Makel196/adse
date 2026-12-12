import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyUpdate,
  checkForUpdate,
  getCurrentBuildInfo,
  UpdateApplyError,
  type RemoteVersionInfo,
} from "@/services/updateService";
import {
  createManualUpdateFlow,
  nativePackageBusy,
  nativePackageUpdateReady,
  nativePackageUpdateSupported,
  requestNativePackageUpdate,
  type NativePackageUpdate,
} from "@/services/nativeUpdateService";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useAppUpdates() {
  const current = getCurrentBuildInfo();
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [remoteInfo, setRemoteInfo] = useState<RemoteVersionInfo | null>(null);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [nativePackage, setNativePackage] = useState<NativePackageUpdate | null>(null);
  const [nativeReady, setNativeReady] = useState(nativePackageUpdateReady);
  const nativeSupported = nativePackageUpdateSupported();

  const isStandalone =
    typeof window !== "undefined" &&
    (/ADSEAndroid\//.test(window.navigator.userAgent) ||
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const isIos =
    typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent);

  const installUpdateNow = useCallback(async () => {
    setDialogOpen(false);
    setApplying(true);
    setApplyError(null);
    try {
      await new Promise((r) => window.setTimeout(r, 950));
      await applyUpdate();
      return true;
    } catch (error) {
      setApplyError(error instanceof UpdateApplyError ? error.message : "Güncelleme tamamlanamadı. İnternet bağlantını kontrol edip yeniden dene.");
      setApplying(false);
      setDialogOpen(true);
      return false;
    }
  }, []);

  const applyRef = useRef(installUpdateNow);
  applyRef.current = installUpdateNow;
  const flow = useRef<ReturnType<typeof createManualUpdateFlow> | null>(null);
  if (!flow.current) flow.current = createManualUpdateFlow({
    native: nativeSupported,
    requestNative: requestNativePackageUpdate,
    checkWeb: checkForUpdate,
    applyWeb: () => applyRef.current(),
    onChecking: setChecking,
    onNative: setNativePackage,
    onWebResult: (result) => {
      setCheckError(result.error);
      if (result.status === "success") {
        setHasUpdate(result.hasUpdate);
        setRemoteInfo(result.remote);
        setCheckedAt(Date.now());
      }
    },
  });
  const checkNow = useCallback((manual = false) => manual ? flow.current!.manualCheck() : flow.current!.passiveCheck(), []);
  const installNativeUpdate = useCallback(() => flow.current!.install(), []);

  const triggerPwaInstall = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      return true;
    }
    return false;
  }, [installPrompt]);

  useEffect(() => {
    flow.current!.start();
    void checkNow();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkNow();
      }
    }, 180000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkNow();
        flow.current!.status();
      } else {
        flow.current!.cancel();
      }
    };

    const onNativeStatus = (event: Event) => flow.current!.receive((event as CustomEvent).detail);
    const onNativeReady = () => { setNativeReady(nativePackageUpdateReady()); flow.current!.status(); };
    const cancelManual = () => flow.current!.cancel();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    window.addEventListener("focus", onVisibility);
    window.addEventListener("pageshow", onVisibility);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("adse-update-status", onNativeStatus);
    window.addEventListener("adse-intro-ready", onNativeReady);
    window.addEventListener("pagehide", cancelManual);
    window.addEventListener("adse-app-hidden", cancelManual);
    const nativeStatusTimer = window.setTimeout(onNativeReady, 0);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
      window.removeEventListener("focus", onVisibility);
      window.removeEventListener("pageshow", onVisibility);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("adse-update-status", onNativeStatus);
      window.removeEventListener("adse-intro-ready", onNativeReady);
      window.removeEventListener("pagehide", cancelManual);
      window.removeEventListener("adse-app-hidden", cancelManual);
      window.clearTimeout(nativeStatusTimer);
      flow.current!.dispose();
    };
  }, [checkNow]);

  useEffect(() => {
    if (dialogOpen) flow.current!.status();
  }, [dialogOpen]);

  return {
    currentVersion: current.version,
    currentBuildId: current.buildId,
    checking,
    applying,
    hasUpdate,
    remoteInfo,
    checkedAt,
    checkError,
    applyError,
    dialogOpen,
    setDialogOpen,
    checkNow,
    installUpdateNow,
    nativeSupported,
    nativeReady,
    nativePackage,
    nativeBusy: nativePackageBusy(nativePackage),
    installNativeUpdate,
    canInstallPrompt: Boolean(installPrompt),
    triggerPwaInstall,
    isStandalone,
    isIos,
  };
}
