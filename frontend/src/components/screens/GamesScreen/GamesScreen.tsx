import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Pill } from "@/components/atoms/Pill";
import { Squircle } from "@/components/atoms/Squircle";
import { CoupleQuizGame } from "@/components/organisms/CoupleQuizGame";
import { ReflexDuelGame } from "@/components/organisms/ReflexDuelGame";
import { SpinDecisionWheel } from "@/components/organisms/SpinDecisionWheel";
import { WHEEL_CHALLENGES } from "@/constants/quizQuestions";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { isRunning, stepCount } from "@/utils/gameScores";
import { getPartners } from "@/utils/partners";
import { ChallengeList } from "./ChallengeList";
import { Scoreboard } from "./Scoreboard";
import { StepRacePanel } from "./StepRacePanel";

const games = [
  { key: "challenges", label: "Yarışmalar", icon: "trophy" },
  { key: "reflex", label: "Refleks", icon: "bolt" },
  { key: "quiz", label: "Beni tanı", icon: "spark" },
  { key: "wheel", label: "Görev çarkı", icon: "dice" },
] as const;
type GameSubTab = "steps" | (typeof games)[number]["key"];

export function GamesScreen() {
  const { state, notificationDestination } = useAppStore();
  const challenges = state.challenges.filter((item) => !item.deleted);
  const manual = challenges.filter((item) => !item.stepRace);
  const [clock, setClock] = useState(Date.now);
  const activeRace = challenges.find(({ stepRace }) => stepRace && isRunning(stepRace, clock))?.stepRace;
  const [tab, setTab] = useState<GameSubTab>(() => activeRace ? "steps" : "challenges");
  const panel = useRef<HTMLDivElement>(null);
  const targetId = notificationDestination?.category === "games" ? notificationDestination.entityId : undefined;
  const targetQuiz = targetId && state.quizRounds.some((round) => round.id === targetId);
  const targetPartner = targetId === "adil" || targetId === "sevgi" ? targetId : null;
  const targetReflex = targetPartner && state.reflexRecords[targetPartner];
  const targetChallenge = targetId && challenges.find((item) => item.id === targetId);
  const targetTab: GameSubTab = targetQuiz ? "quiz" : targetReflex ? "reflex"
    : targetChallenge && targetChallenge.stepRace ? "steps" : "challenges";

  useEffect(() => {
    if (notificationDestination?.category === "games") setTab(targetTab);
  }, [notificationDestination, targetTab]);
  const missingTarget = useNotificationTarget(notificationDestination, "games",
    Boolean(targetQuiz || targetPartner || targetChallenge), tab === targetTab);

  const endsAt = activeRace?.endsAt;
  useEffect(() => {
    if (!endsAt) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(0, endsAt - Date.now()) + 1);
    return () => window.clearTimeout(timer);
  }, [endsAt]);

  function selectTab(next: GameSubTab) {
    setTab(next);
    window.requestAnimationFrame(() => {
      const node = panel.current;
      if (!node) return;
      const viewport = node.closest(".app-scroll-area")?.getBoundingClientRect();
      // On short screens the new game can be entirely behind the floating dock.
      if (viewport && viewport.bottom - node.getBoundingClientRect().top < 200) {
        node.scrollIntoView({ block: "start" });
      }
    });
  }

  const adil = stepCount(activeRace?.entries.adil);
  const sevgi = stepCount(activeRace?.entries.sevgi);
  const profiles = getPartners(state);
  const stepLabel = !activeRace ? "Günlük adımlarınızla yarışın" :
    adil === undefined || sevgi === undefined ? "Yarış sürüyor · Adımlar bekleniyor" :
    adil === sevgi ? "Adımlarınız eşit" :
    `${profiles[adil > sevgi ? "adil" : "sevgi"].name} ${Math.abs(adil - sevgi).toLocaleString("tr-TR")} adım önde`;

  return (
    <div style={{ display: "flex", flexDirection: "column", minWidth: 0, gap: 12, overflowWrap: "anywhere" }}>
      <Scoreboard hasActiveRace={Boolean(activeRace)} hasManualPoints={manual.some(({ scores }) => scores.adil > 0 || scores.sevgi > 0)} />
      <div role="group" aria-label="Oyun seç" style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0,1fr)" }}>
        <Squircle as="button" radius={radii.control} background={colors.cardMint}
          aria-label="Adım yarışı" aria-describedby="step-race-summary" aria-pressed={tab === "steps"} onClick={() => selectTab("steps")}
          style={{ display: "flex", alignItems: "center", gap: 11, padding: "10px 13px", textAlign: "left" }}>
          <Squircle as="span" radius={radii.button} background={colors.surfaceRaised}
            style={{ width: 42, height: 42, flexShrink: 0, display: "grid", placeItems: "center" }}>
            <Icon name="steps" size={26} />
          </Squircle>
          <span style={{ minWidth: 0, display: "grid", flex: 1, gap: 2 }}>
            <strong style={{ color: colors.ink, fontSize: 15 }}>Adım yarışı</strong>
            <span id="step-race-summary" style={{ color: colors.green, fontSize: 12, lineHeight: 1.5, fontWeight: 600 }}>{stepLabel}</span>
          </span>
          <Icon name={tab === "steps" ? "check" : "chevron-right"} size={20} color={colors.green} />
        </Squircle>
        <div className="screen-filters">
          {games.map(({ key, icon, label }) =>
            <Pill key={key} label={label} icon={icon} selected={tab === key} onClick={() => selectTab(key)} />)}
        </div>
      </div>
      <div ref={panel} style={{ minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 12, scrollMarginTop: 10 }}>
        {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
        {tab === "steps" && <StepRacePanel />}
        {tab === "challenges" && <ChallengeList challenges={manual} />}
        {tab === "reflex" && <Squircle radius={radii.card} id={targetReflex && targetPartner ? notificationTargetId("games", targetPartner) : undefined}>
          <ReflexDuelGame />
        </Squircle>}
        {tab === "quiz" && <CoupleQuizGame />}
        {tab === "wheel" && <SpinDecisionWheel title="Tatlı görev çarkı" subtitle="Birbirinize küçük sürprizler hazırlayın."
          items={WHEEL_CHALLENGES} buttonLabel="Görev çek" />}
      </div>
    </div>
  );
}
