import { useCallback, useEffect, useRef, useState } from "react";
import { ToastBanner } from "@/components/molecules/ToastBanner";
import { SplashScreen } from "@/components/organisms/SplashScreen";
import { SyncSettingsSheet } from "@/components/organisms/SyncSettingsSheet";
import { TransitionSplash } from "@/components/organisms/TransitionSplash";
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

function AppShell() {
  const { activePartner, activeTab, toast, updates } = useAppStore();
  const [splashVisible, setSplashVisible] = useState(true);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const prevPartnerRef = useRef(activePartner);

  // Onboarding'den profil seçildiğinde hoş geldin ara splash ekranını göster
  useEffect(() => {
    const prev = prevPartnerRef.current;
    prevPartnerRef.current = activePartner;
    if (!prev && activePartner) {
      setWelcomeVisible(true);
      const timer = window.setTimeout(() => setWelcomeVisible(false), 1150);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activePartner]);

  const handleSplashDone = useCallback(() => {
    setSplashVisible(false);
  }, []);

  if (!activePartner) {
    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div className="app-phone-shell" style={{ position: "relative" }}>
          <ToastBanner toast={toast} />
          <OnboardingScreen />
          <SyncSettingsSheet />
          <UpdateDialog />
          {splashVisible && <SplashScreen onDone={handleSplashDone} />}
          <TransitionSplash visible={updates.applying} variant="updating" />
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        justifyContent: "center",
      }}
    >
      <MobileAppLayout>
        {activeTab === "home" && <HomeScreen />}
        {activeTab === "movies" && <MoviesScreen />}
        {activeTab === "savings" && <SavingsScreen />}
        {activeTab === "games" && <GamesScreen />}
        {activeTab === "explore" && <ExploreScreen />}
      </MobileAppLayout>

      {splashVisible && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            width: "100%",
            maxWidth: 430,
            overflow: "hidden",
            borderRadius: "inherit",
            zIndex: 110,
          }}
        >
          <SplashScreen onDone={handleSplashDone} />
        </div>
      )}

      {welcomeVisible && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            width: "100%",
            maxWidth: 430,
            overflow: "hidden",
            borderRadius: "inherit",
            zIndex: 105,
          }}
        >
          <TransitionSplash
            visible={welcomeVisible}
            variant="welcome"
            partner={activePartner}
          />
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
