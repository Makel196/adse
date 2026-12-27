import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ChallengeItem, StepRace } from "@shared/types";
import { useAppStore } from "@/hooks/useAppStore";
import { hasStepReader, requestSteps, typesSteps, type StepAction, type StepResult, type StepSource } from "@/services/stepReader";
import { scheduleStepRefresh } from "@/services/stepRefresh";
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
  source: StepSource | null;
  linked: boolean;
  busy: boolean;
  status: StepResult["status"] | "recount" | null;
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
  const key = race && !race.closedAt ? JSON.stringify([identity, activePartner, walk.id, race.startedAt, race.endsAt])
    + (race.calendarDay ? ":day" : "") : null;
  const current = useRef(key);
  const pending = useRef<AbortController | null>(null);
  const [grant, setGrant] = useState(savedGrant);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<StepControls["status"]>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const lastChecked = useRef(0);
  const [source, setSource] = useState<StepSource | null>(null);
  // A phone that moved to the Google Play edition may still hold a grant it can no longer use.
  const linked = !!key && grant === key && !typesSteps();
  // Earlier versions could share a total of every app, counting the phone and Samsung Health twice.
  // Stop refreshing it and ask for a new single-source reading, which replaces the inflated total.
  const doubled = !!key && grant === key + ":all" && !typesSteps();
  const latest = useRef({ walk, updateStepRace, linked });
  latest.current = { walk, updateStepRace, linked };
  useEffect(() => {
    if (race && grant && !linked && !doubled && savedGrant() === grant) {
      saveGrant(null);
      setGrant(null);
    }
  }, [race, grant, linked, doubled]);
  useLayoutEffect(() => {
    current.current = key;
    lastChecked.current = 0;
    setSource(null);
    setStatus(null); setBusy(false); setCheckedAt(0);
    return () => {
      current.current = null;
      pending.current?.abort();
      pending.current = null;
    };
  }, [key]);

  const dispatch = useCallback((command: StepAction): boolean => {
    const { walk, linked } = latest.current;
    const interval = walk?.stepRace;
    if (!key || current.current !== key || !interval) return false;
    if (command === "disconnect") {
      pending.current?.abort(); pending.current = null;
      saveGrant(null); setGrant(null); setBusy(false); setStatus("disconnected");
      setSource(null);
      void requestSteps("disconnect", interval);
      return true;
    }
    if (pending.current || (!linked && command !== "connect" && command !== "settings") ||
        !canRefreshRace(interval, Date.now()) || document.visibilityState !== "visible") return false;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    void requestSteps(command, interval, controller.signal).then(result => {
      if (controller.signal.aborted || current.current !== key || pending.current !== controller) return;
      pending.current = null;
      setBusy(false);
      setStatus(result.status);
      if (result.status === "permission" || result.status === "unsupported") {
        if (savedGrant() === grant) saveGrant(null);
        setGrant(null);
      }
      if (result.status !== "ok" && result.status !== "no-data") return;
      if (command === "connect") {
        // An empty reading must not present an old mixed total as a fresh single-source one.
        if (result.status === "no-data" && savedGrant() === key + ":all") return;
        saveGrant(key); setGrant(key);
      } else if (command !== "read" || !latest.current.linked) return;
      lastChecked.current = Date.now();
      setCheckedAt(lastChecked.current);
      if (result.status !== "ok") return;
      setSource(result.source ?? "samsung");
      latest.current.updateStepRace(walk.id, result.total, result.measuredAt);
    });
    return true;
  }, [key, grant]);

  const run = useCallback((action: StepAction) => {
    if (dispatch(action) && (action === "read" || action === "connect"))
      window.dispatchEvent(new Event("adse-steps-refresh"));
  }, [dispatch]);

  const start = race?.startedAt, end = race?.endsAt, closedAt = race?.closedAt;
  useEffect(() => {
    if (!linked || !start || !end || closedAt || !hasStepReader()) return;
    return scheduleStepRefresh({
      race: { startedAt: start, endsAt: end, closedAt },
      read: () => dispatch("read"),
      lastChecked: () => lastChecked.current,
    });
  }, [linked, dispatch, start, end, closedAt]);

  return <StepContext.Provider value={{ linked, source, busy, status: status ?? (doubled ? "recount" : null), run, checkedAt }}>{children}</StepContext.Provider>;
}
