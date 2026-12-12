import { ToastBanner } from "@/components/molecules/ToastBanner";
import { SyncSettingsSheet } from "@/components/organisms/SyncSettingsSheet";
import { TransitionSplash } from "@/components/organisms/TransitionSplash";
import { SplashScreen } from "@/components/organisms/SplashScreen";
import { UpdateDialog } from "@/components/organisms/UpdateDialog";
import { ExploreScreen } from "@/components/screens/ExploreScreen";
import { GamesScreen } from "@/components/screens/GamesScreen";
import { HomeScreen } from "@/components/screens/HomeScreen";
import { MoviesScreen } from "@/components/screens/MoviesScreen";
import { OnboardingScreen } from "@/components/screens/OnboardingScreen";
import { SavingsScreen } from "@/components/screens/SavingsScreen";
import { MobileAppLayout } from "@/components/templates/MobileAppLayout";
import { useAppStore } from "@/hooks/useAppStore";
import { AppProvider } from "@/store/AppContext";
import { CloudProvider } from "@/store/CloudContext";
import { useSoundInteractions } from "@/hooks/useSoundInteractions";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import {
  CloudAccess,
  capturePendingCloudInvite,
} from "@/components/organisms/CloudAccess";
import type { PartnerId } from "@shared/types";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export function AppShell() {
  const [showEntrance, setShowEntrance] = useState(true);
  const [welcome, setWelcome] = useState<{ key: string; partner: PartnerId } | null>(null);
  const previousEntry = useRef<string | null | undefined>(undefined);
  const finishEntrance = useCallback(() => setShowEntrance(false), []);
  useSoundInteractions();
  const cloud = useCloudAccount();
  useEffect(() => {
    capturePendingCloudInvite();
  }, []);
  const { activePartner, activeTab, toast, updates } = useAppStore();
  const readyPartner = cloud.configured
    ? cloud.user && cloud.room ? cloud.room.partner : null
    : activePartner;
  const entryKey = readyPartner
    ? cloud.configured
      ? JSON.stringify([cloud.user?.id, cloud.room?.id, readyPartner])
      : `local:${readyPartner}`
    : null;

  useLayoutEffect(() => {
    if (showEntrance) return;
    // A remembered session already has the opening scene. New profile entry gets its own welcome.
    if (previousEntry.current === undefined) {
      if (cloud.configured && cloud.loading) return;
      previousEntry.current = entryKey;
      return;
    }
    if (previousEntry.current === entryKey) return;
    previousEntry.current = entryKey;
    setWelcome(entryKey && readyPartner ? { key: entryKey, partner: readyPartner } : null);
  }, [cloud.configured, cloud.loading, entryKey, readyPartner, showEntrance]);

  useEffect(() => {
    if (!welcome) return;
    const timer = window.setTimeout(() => setWelcome(null), 1300);
    return () => window.clearTimeout(timer);
  }, [welcome]);

  const connecting = cloud.configured && cloud.loading && !cloud.room;
  const blocking = updates.applying || Boolean(welcome) || connecting;
  return (
    <div className="app-phone-shell">
      {showEntrance ? (
        <SplashScreen onDone={finishEntrance} />
      ) : (
        <>
          <div
            inert={blocking}
            aria-hidden={blocking || undefined}
            style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
          >
            {cloud.configured && (!cloud.user || !cloud.room) ? (
              <CloudAccess />
            ) : activePartner ? (
              <MobileAppLayout>
                {activeTab === "home" && <HomeScreen />}
                {activeTab === "movies" && <MoviesScreen />}
                {activeTab === "savings" && <SavingsScreen />}
                {activeTab === "games" && <GamesScreen />}
                {activeTab === "explore" && <ExploreScreen />}
              </MobileAppLayout>
            ) : (
              <OnboardingScreen />
            )}
            <ToastBanner toast={toast} />
            <SyncSettingsSheet />
            <UpdateDialog />
          </div>
          {updates.applying ? (
            <TransitionSplash visible variant="updating" />
          ) : welcome ? (
            <TransitionSplash key={welcome.key} visible variant="welcome" partner={welcome.partner} />
          ) : (
            <TransitionSplash visible={connecting} variant="syncing" />
          )}
        </>
      )}
    </div>
  );
}
export function App() {
  return (
    <CloudProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </CloudProvider>
  );
}
export default App;
