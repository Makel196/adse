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
import { useCallback, useEffect, useState } from "react";

function AppShell() {
  const [showEntrance, setShowEntrance] = useState(true);
  const finishEntrance = useCallback(() => setShowEntrance(false), []);
  useSoundInteractions();
  const cloud = useCloudAccount();
  useEffect(() => {
    capturePendingCloudInvite();
  }, []);
  const { activePartner, activeTab, toast, updates } = useAppStore();
  return (
    <div className="app-phone-shell">
      {showEntrance ? (
        <SplashScreen onDone={finishEntrance} />
      ) : (
        <>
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
          <TransitionSplash visible={updates.applying} variant="updating" />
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
