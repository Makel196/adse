import { useCallback, useEffect, useState } from "react";
import {
  applyUpdate,
  checkForUpdate,
  getCurrentBuildInfo,
  UpdateApplyError,
  type RemoteVersionInfo,
} from "@/services/updateService";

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

  const isStandalone =
    typeof window !== "undefined" &&
    (/ADSEAndroid\//.test(window.navigator.userAgent) ||
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const isIos =
    typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent);

  const checkNow = useCallback(async () => {
    setChecking(true);
    const result = await checkForUpdate();
    setCheckError(result.error);
    if (result.status === "success") {
      setHasUpdate(result.hasUpdate);
      setRemoteInfo(result.remote);
      setCheckedAt(Date.now());
    }
    setChecking(false);
    return result;
  }, []);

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
    void checkNow();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkNow();
      }
    }, 180000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkNow();
      }
    };

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    window.addEventListener("focus", onVisibility);
    window.addEventListener("pageshow", onVisibility);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
      window.removeEventListener("focus", onVisibility);
      window.removeEventListener("pageshow", onVisibility);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, [checkNow]);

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
    canInstallPrompt: Boolean(installPrompt),
    triggerPwaInstall,
    isStandalone,
    isIos,
  };
}
