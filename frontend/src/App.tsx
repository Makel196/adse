import { ToastBanner } from "@/components/molecules/ToastBanner";
import { SyncSettingsSheet } from "@/components/organisms/SyncSettingsSheet";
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
  const { activePartner, activeTab, toast } = useAppStore();

  if (!activePartner) {
    return (
      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", justifyContent: "center" }}>
        <ToastBanner toast={toast} />
        <OnboardingScreen />
        <SyncSettingsSheet />
      </div>
    );
  }

  return (
    <MobileAppLayout>
      {activeTab === "home" && <HomeScreen />}
      {activeTab === "movies" && <MoviesScreen />}
      {activeTab === "savings" && <SavingsScreen />}
      {activeTab === "games" && <GamesScreen />}
      {activeTab === "explore" && <ExploreScreen />}
    </MobileAppLayout>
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
