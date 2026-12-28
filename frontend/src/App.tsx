import { ToastBanner } from "@/components/molecules/ToastBanner";
import { SyncSettingsSheet } from "@/components/organisms/SyncSettingsSheet";
import { TransitionSplash } from "@/components/organisms/TransitionSplash";
import { SplashScreen } from "@/components/organisms/SplashScreen";
import { UpdateDialog } from "@/components/organisms/UpdateDialog";
import { NotificationsSheet } from "@/components/organisms/NotificationsSheet";
import { OfflineAccess } from "@/components/organisms/OfflineAccess";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { getCoupleName } from "@/utils/partners";
import { ExploreScreen } from "@/components/screens/ExploreScreen";
import { GamesScreen } from "@/components/screens/GamesScreen";
import { HomeScreen } from "@/components/screens/HomeScreen";
import { MoviesScreen } from "@/components/screens/MoviesScreen";
import { OnboardingScreen } from "@/components/screens/OnboardingScreen";
import { SavingsScreen } from "@/components/screens/SavingsScreen";
import { MobileAppLayout } from "@/components/templates/MobileAppLayout";
import { TermsGate } from "@/components/organisms/TermsGate";
import { termsAccepted } from "@/utils/safety";
import { useAppStore } from "@/hooks/useAppStore";
import { AppProvider } from "@/store/AppContext";
import { StepSync } from "@/store/StepSync";
import { CloudProvider } from "@/store/CloudContext";
import { useSoundInteractions } from "@/hooks/useSoundInteractions";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { usePlayerQuiet } from "@/services/playerQuietService";
import {
  CloudAccess,
  capturePendingCloudInvite,
} from "@/components/organisms/CloudAccess";
import type { PartnerId } from "@shared/types";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const desktopFrameQuery = "(min-width: 768px) and (hover: hover) and (pointer: fine)";
function frameRadius() {
  return typeof window !== "undefined" &&
    document.documentElement.dataset.systemInsets !== "native" &&
    window.matchMedia(desktopFrameQuery).matches ? radii.xl : 0;
}

export function AppShell() {
  const playerQuiet = usePlayerQuiet();
  const [shellRadius, setShellRadius] = useState(frameRadius);
  useEffect(() => {
    const media = window.matchMedia(desktopFrameQuery);
    const update = () => setShellRadius(frameRadius());
    if (media.addEventListener) media.addEventListener("change", update);
    else media.addListener(update);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", update);
      else media.removeListener(update);
    };
  }, []);
  useSoundInteractions();
  const cloud = useCloudAccount();
  const { state, activePartner, activeTab, toast, updates } = useAppStore();
  const [knownWorld, setKnownWorld] = useState(() => Boolean(activePartner));
  const [launchStage, setLaunchStage] = useState<"checking" | "intro" | "ready">(cloud.demo ? "ready" : "intro");
  const [welcome, setWelcome] = useState<{ key: string; partner: PartnerId } | null>(null);
  const previousEntry = useRef<string | null | undefined>(undefined);
  const [accepted, setAccepted] = useState(termsAccepted);
  const finishEntrance = useCallback(() => setLaunchStage("checking"), []);
  useEffect(() => {
    capturePendingCloudInvite();
  }, []);
  const verifiedWorld = Boolean(cloud.user && cloud.room);
  const usableWorld = verifiedWorld || Boolean(cloud.offlineWorld);
  const readyPartner = cloud.configured
    ? verifiedWorld ? cloud.room!.partner : cloud.offlineWorld?.partner ?? null
    : activePartner;
  const entryKey = readyPartner
    ? cloud.configured
      ? JSON.stringify([
          verifiedWorld ? cloud.user?.id : cloud.offlineWorld?.userId,
          verifiedWorld ? cloud.room?.id : cloud.offlineWorld?.roomId,
          readyPartner,
        ])
      : `local:${readyPartner}`
    : null;

  useLayoutEffect(() => {
    if (readyPartner) setKnownWorld(true);
    if (launchStage === "checking" && (!cloud.configured || !cloud.loading)) {
      setLaunchStage("ready");
    }
  }, [cloud.configured, cloud.loading, knownWorld, launchStage, readyPartner]);

  useLayoutEffect(() => {
    if (launchStage !== "ready") return;
    // Restored sessions go home; only a new profile entry gets the welcome scene.
    if (previousEntry.current === undefined) {
      if (cloud.configured && cloud.loading) return;
      if (knownWorld && !entryKey) return;
      previousEntry.current = entryKey;
      return;
    }
    if (previousEntry.current === entryKey) return;
    previousEntry.current = entryKey;
    setWelcome(entryKey && readyPartner ? { key: entryKey, partner: readyPartner } : null);
  }, [cloud.configured, cloud.loading, entryKey, knownWorld, launchStage, readyPartner]);

  useEffect(() => {
    if (!welcome) return;
    const timer = window.setTimeout(() => setWelcome(null), 1300);
    return () => window.clearTimeout(timer);
  }, [welcome]);

  const connecting = cloud.configured && cloud.loading && !usableWorld;
  const blocking = updates.applying || Boolean(welcome) || connecting;
  return (
    <Squircle className="app-phone-shell" radius={shellRadius} background={colors.background} clip={shellRadius > 0}>
      {launchStage === "checking" ? (
        <TransitionSplash visible variant="syncing" />
      ) : launchStage === "intro" ? (
        <SplashScreen onDone={finishEntrance} coupleName={(usableWorld || !cloud.configured && activePartner) ? getCoupleName(state) : undefined} />
      ) : (
        <>
          <div
            inert={blocking}
            aria-hidden={blocking || undefined}
            style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, visibility: blocking ? "hidden" : "visible" }}
          >
            {!accepted ? (
              <TermsGate onAccept={() => setAccepted(true)} />
            ) : cloud.configured && !usableWorld ? (
              cloud.networkOnline === false ? (
                <OfflineAccess knownWorld={knownWorld} loading={cloud.loading} onRetry={cloud.refresh} />
              ) : <CloudAccess returning={knownWorld} />
            ) : activePartner ? (
              <WorldSteps key={entryKey} demo={cloud.demo} identity={entryKey ?? "local"}>
                <MobileAppLayout>
                  {activeTab === "home" && <HomeScreen />}
                  {activeTab === "movies" && <MoviesScreen />}
                  {activeTab === "savings" && <SavingsScreen />}
                  {activeTab === "games" && <GamesScreen />}
                  {activeTab === "explore" && <ExploreScreen />}
                </MobileAppLayout>
              </WorldSteps>
            ) : (
              <OnboardingScreen />
            )}
            {!playerQuiet && <ToastBanner toast={toast} />}
            <SyncSettingsSheet />
            {!playerQuiet && <UpdateDialog />}
            {!playerQuiet && <NotificationsSheet />}
          </div>
          {updates.applying ? (
            <TransitionSplash visible variant="updating" />
          ) : welcome ? (
            <TransitionSplash key={welcome.key} visible variant="welcome" partner={welcome.partner} displayName={state.partnerProfiles?.[welcome.partner]?.name.trim() || undefined} />
          ) : (
            <TransitionSplash visible={connecting} variant="syncing" />
          )}
        </>
      )}
    </Squircle>
  );
}
/** The example world has no step reader, so it cannot touch this phone's saved step consent. */
function WorldSteps({ demo, identity, children }: { demo: boolean; identity: string; children: ReactNode }) {
  return demo ? <>{children}</> : <StepSync identity={identity}>{children}</StepSync>;
}
/** A separate store per world: leaving the example drops it and reads the phone's own records again. */
function World() {
  const { demo } = useCloudAccount();
  return (
    <AppProvider key={demo ? "demo" : "own"}>
      <AppShell />
    </AppProvider>
  );
}
export function App() {
  return (
    <CloudProvider>
      <World />
    </CloudProvider>
  );
}
export default App;
