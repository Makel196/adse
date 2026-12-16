import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ChallengeItem, StepRace } from "@shared/types";
import { useAppStore } from "@/hooks/useAppStore";
import { hasDailySteps, hasStepReader, requestSteps, type StepAction, type StepComparison, type StepResult } from "@/services/stepReader";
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

type UserAction = Exclude<StepAction, "read-all">;
interface StepControls {
  combined: boolean;
  comparison: StepComparison | null;
  linked: boolean;
  busy: boolean;
  status: StepResult["status"] | "no-alternative" | "no-samsung" | null;
  checkedAt: number;
  run(action: UserAction): void;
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
  const [comparison, setComparison] = useState<StepComparison | null>(null);
  // Preserve legacy Samsung-only opt-ins. Broader reads require a separate native grant too.
  const combined = !!key && !race?.calendarDay && grant === key + ":all";
  const linked = !!key && (grant === key || combined);
  const latest = useRef({ walk, updateStepRace, linked, combined });
  latest.current = { walk, updateStepRace, linked, combined };
  useEffect(() => {
    if (race && grant && !linked && savedGrant() === grant) {
      saveGrant(null);
      setGrant(null);
    }
  }, [race, grant, linked]);
  useLayoutEffect(() => {
    current.current = key;
    lastChecked.current = 0;
    setComparison(null);
    setStatus(null); setBusy(false); setCheckedAt(0);
    return () => {
      current.current = null;
      pending.current?.abort();
      pending.current = null;
    };
  }, [key]);

  const dispatch = useCallback((command: UserAction): boolean => {
    const { walk, linked, combined } = latest.current;
    const interval = walk?.stepRace;
    if (!key || current.current !== key || !interval) return false;
    if (command === "disconnect") {
      pending.current?.abort(); pending.current = null;
      saveGrant(null); setGrant(null); setBusy(false); setStatus("disconnected");
      setComparison(null);
      void requestSteps("disconnect", interval);
      return true;
    }
    if (pending.current || (!linked && command !== "connect" && command !== "settings") ||
        !canRefreshRace(interval, Date.now()) || document.visibilityState !== "visible") return false;
    const action = command === "read" && combined ? "read-all" : command;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    if (action === "compare") setComparison(null);
    void requestSteps(action, interval, controller.signal).then(result => {
      if (controller.signal.aborted || current.current !== key || pending.current !== controller) return;
      pending.current = null;
      setBusy(false);
      setStatus(result.status);
      if (result.status === "permission" || result.status === "unsupported") {
        if (savedGrant() === grant) saveGrant(null);
        setGrant(null);
        setComparison(null);
      }
      if (action === "compare") {
        if (result.status === "comparison") setComparison(result);
        return;
      }
      if (result.status !== "ok" && result.status !== "no-data") return;
      if (result.status === "no-data" && (action === "connect-all" || (action === "connect" && combined))) {
        setComparison(null);
        if (combined && !hasDailySteps()) {
          // Older APKs changed the source on an empty response. Don't relabel a prior score.
          saveGrant(null); setGrant(null); setStatus("no-data");
        } else setStatus(combined ? "no-samsung" : "no-alternative");
        return;
      }
      if (action === "connect" || action === "connect-all") {
        const consent = action === "connect-all" ? key + ":all" : key;
        saveGrant(consent); setGrant(consent); setComparison(null);
      } else if (command !== "read" || !latest.current.linked) return;
      else setComparison(previous => previous && result.status === "ok" &&
        (combined ? previous.combinedTotal : previous.samsungTotal) === result.total ? previous : null);
      lastChecked.current = Date.now();
      setCheckedAt(lastChecked.current);
      if (result.status === "ok") latest.current.updateStepRace(walk.id, result.total, result.measuredAt);
    });
    return true;
  }, [key, grant]);

  const run = useCallback((action: UserAction) => {
    if (dispatch(action) && (action === "read" || action === "connect" || action === "connect-all"))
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

  return <StepContext.Provider value={{ linked, combined, comparison, busy, status, run, checkedAt }}>{children}</StepContext.Provider>;
}
