import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ChallengeItem, StepRace } from "@shared/types";
import { useAppStore } from "@/hooks/useAppStore";
import { hasStepReader, requestSteps, type StepAction, type StepResult } from "@/services/stepReader";
import { canRefreshRace } from "@/utils/gameScores";

const GRANT = "adse_step_race_consent_v1";
export type Walk = ChallengeItem & { stepRace: StepRace };
export function orderedWalks(challenges: ChallengeItem[]) {
  return challenges.filter((item): item is Walk => !item.deleted && !!item.stepRace)
    .sort((a, b) => b.stepRace.startedAt - a.stepRace.startedAt || a.id.localeCompare(b.id, "en"));
}
function savedGrant() {
  try { return localStorage.getItem(GRANT); } catch { return null; }
}
function saveGrant(value: string | null) {
  try {
    if (value) localStorage.setItem(GRANT, value);
    else localStorage.removeItem(GRANT);
  } catch { /* This session still works without persistent consent. */ }
}

interface StepControls {
  linked: boolean;
  busy: boolean;
  status: StepResult["status"] | null;
  checkedAt: number;
  run(action: StepAction): void;
}
const StepContext = createContext<StepControls | null>(null);
export const useStepControls = () => useContext(StepContext);

/** Keep the foreground reader alive across tab changes, but never across account or race changes. */
export function StepSync({ identity, children }: { identity: string; children: ReactNode }) {
  const { state, activePartner, updateStepRace } = useAppStore();
  const walk = orderedWalks(state.challenges)[0];
  const race = walk?.stepRace;
  const key = race && !race.closedAt ? JSON.stringify([identity, activePartner, walk.id, race.startedAt, race.endsAt]) : null;
  const current = useRef(key);
  const pending = useRef<AbortController | null>(null);
  const [grant, setGrant] = useState(savedGrant);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StepControls["status"]>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const linked = !!key && grant === key;
  const latest = useRef({ walk, updateStepRace, linked });
  latest.current = { walk, updateStepRace, linked };
  useEffect(() => {
    if (race && grant && grant !== key && savedGrant() === grant) {
      saveGrant(null);
      setGrant(null);
    }
  }, [race, grant, key]);
  useLayoutEffect(() => {
    current.current = key;
    setStatus(null); setBusy(false); setCheckedAt(0);
    return () => {
      current.current = null;
      pending.current?.abort();
      pending.current = null;
    };
  }, [key]);

  const run = useCallback((action: StepAction) => {
    const { walk, linked } = latest.current;
    const interval = walk?.stepRace;
    if (!key || current.current !== key || !interval) return;
    if (action === "disconnect") {
      pending.current?.abort(); pending.current = null;
      saveGrant(null); setGrant(null); setBusy(false); setStatus("disconnected");
      void requestSteps(action, interval);
      return;
    }
    if (pending.current || (action === "read" && !linked) ||
        !canRefreshRace(interval, Date.now()) || document.visibilityState !== "visible") return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    void requestSteps(action, interval, controller.signal).then(result => {
      if (controller.signal.aborted || current.current !== key || pending.current !== controller) return;
      pending.current = null;
      setBusy(false);
      setStatus(result.status);
      if (result.status === "permission" || result.status === "unsupported") {
        if (savedGrant() === key) saveGrant(null);
        setGrant(null);
      }
      if (result.status !== "ok" && result.status !== "no-data") return;
      if (action !== "connect" && (action !== "read" || !latest.current.linked)) return;
      if (action === "connect") { saveGrant(key); setGrant(key); }
      setCheckedAt(Date.now());
      if (result.status === "ok") latest.current.updateStepRace(walk.id, result.total, result.measuredAt);
    });
  }, [key]);

  const end = race?.endsAt;
  useEffect(() => {
    if (!linked || !end || !hasStepReader()) return;
    let lastAttempt = checkedAt;
    const refresh = () => {
      const now = Date.now();
      if (!latest.current.walk || !canRefreshRace(latest.current.walk.stepRace, now)) return;
      if (document.visibilityState !== "visible" || pending.current || now - lastAttempt < 15_000 ||
          (now >= end && checkedAt >= end) || !document.documentElement.dataset.introToken) return;
      lastAttempt = now;
      run("read");
    };
    refresh();
    const timer = window.setInterval(refresh, 120_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("adse-intro-ready", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("adse-intro-ready", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [linked, run, end, checkedAt]);

  return <StepContext.Provider value={{ linked, busy, status, run, checkedAt }}>{children}</StepContext.Provider>;
}
