import type { ChallengeItem, CoupleAppState, GameScores, PartnerId, ScoreSeason, StepRace } from "@shared/types";
import { createId } from "./id";

export const RACE_DAY = 86_400_000;
export const RACE_DAYS = [1, 3, 7] as const;
export const MAX_STEP_TOTAL = 10_000_000;
export const STEPS_PER_POINT = 1_000;
const seats = ["adil", "sevgi"] as const;
const zero = (): GameScores => ({ adil: 0, sevgi: 0 });

function orderedSeasons(seasons: ScoreSeason[] = []) {
  return [...new Map(seasons.map(item => [item.id, item])).values()]
    .sort((a, b) => b.updatedAt - a.updatedAt || b.id.localeCompare(a.id, "en")).slice(0, 10);
}

export function currentSeason(state: CoupleAppState) {
  return orderedSeasons(state.scoreSeasons)[0]?.updatedAt ?? 0;
}

export function getGameScores(state: CoupleAppState): GameScores {
  const since = currentSeason(state);
  const scores = { ...state.bonusPoints };
  for (const item of state.challenges) {
    if (item.deleted) continue;
    if (item.stepRace) {
      // A previous round may have been started on a phone with a faster clock.
      if ((item.scoreResetAt ?? 0) !== since) continue;
      for (const seat of seats)
        scores[seat] += Math.floor((item.stepRace.entries[seat]?.total ?? 0) / STEPS_PER_POINT);
    } else {
      for (const seat of seats) scores[seat] += item.scores[seat];
    }
  }
  return scores;
}

export function isRunning(race: StepRace, now = Date.now()) {
  return !race.closedAt && now < race.endsAt;
}

export function canRefreshRace(race: StepRace, now: number) {
  return !race.closedAt && now >= race.startedAt && now < race.endsAt + RACE_DAY;
}

export function createStepRace(state: CoupleAppState, partner: PartnerId, days: number, now: number) {
  if (!RACE_DAYS.some(n => n === days) || now <= currentSeason(state) ||
      state.challenges.some(item => !item.deleted && item.stepRace && isRunning(item.stepRace, now))) return null;
  const challenge: ChallengeItem = {
    id: createId("walk"), title: days + " günlük adım yarışı", icon: "steps",
    description: "Süre dolduğunda en çok adımı atan kazanır.",
    createdBy: partner, scores: zero(), targetScore: STEPS_PER_POINT, updatedAt: now,
    scoreResetAt: currentSeason(state) || undefined,
    stepRace: { startedAt: now, endsAt: now + days * RACE_DAY, entries: {} },
  };
  return challenge;
}

// A measurement replaces its previous cumulative total, never adds a delta.
// Samsung may revise a synced count downwards, so recency beats the highest value.
export function shareSteps(item: ChallengeItem, partner: PartnerId, total: number | undefined, at: number, now: number) {
  const race = item.stepRace;
  if (!race || item.deleted || !Number.isSafeInteger(at)) return item;
  const prior = race.entries[partner];
  if (total !== undefined) {
    if (!canRefreshRace(race, now) || !Number.isSafeInteger(total) || total < 0 || total > MAX_STEP_TOTAL ||
        at < race.startedAt || at > now + 60_000 || at > race.endsAt + RACE_DAY || at <= (prior?.measuredAt ?? 0)) return item;
    // Avoid a new cloud write for every poll while standing still. Keep one final reading.
    if (total === prior?.total && (at < race.endsAt || prior.measuredAt >= race.endsAt)) return item;
  } else if (prior?.total === undefined) return item;
  const measuredAt = total === undefined ? Math.max(now, prior!.measuredAt + 1) : at;
  return {
    ...item, updatedAt: Math.max(item.updatedAt + 1, measuredAt),
    stepRace: { ...race, entries: { ...race.entries, [partner]: { total, measuredAt } } },
  };
}

export function adjustChallenge(item: ChallengeItem, seat: PartnerId, delta: number, now: number): ChallengeItem {
  if (item.deleted || item.stepRace || (delta !== 1 && delta !== -1)) return item;
  if (delta === 1 && seats.some(s => item.scores[s] >= item.targetScore)) return item;
  if (delta === -1 && !item.scores[seat]) return item;
  const updatedAt = Math.max(now, item.updatedAt + 1);
  return {
    ...item, updatedAt,
    scores: { ...item.scores, [seat]: item.scores[seat] + delta },
    scoreChangedAt: { ...(item.scoreChangedAt ?? { adil: item.updatedAt, sevgi: item.updatedAt }), [seat]: updatedAt },
  };
}

export function resetChallenge(item: ChallengeItem, now: number): ChallengeItem {
  if (item.deleted || item.stepRace) return item;
  const updatedAt = Math.max(item.updatedAt + 1, now);
  return { ...item, scores: zero(), updatedAt, scoreResetAt: updatedAt, scoreChangedAt: undefined };
}

export function resetScores(state: CoupleAppState, partner: PartnerId, now: number): CoupleAppState {
  const updatedAt = Math.max(now, currentSeason(state) + 1);
  const season = { id: createId("season"), updatedAt, scores: getGameScores(state), resetBy: partner };
  return {
    ...state, bonusPoints: zero(),
    scoreSeasons: orderedSeasons([season, ...(state.scoreSeasons ?? [])]),
    challenges: state.challenges.map(item => {
      if (!item.stepRace) return resetChallenge(item, updatedAt);
      if (item.deleted || item.stepRace.closedAt) return item;
      return { ...item, updatedAt: Math.max(item.updatedAt + 1, updatedAt),
        stepRace: { ...item.stepRace, closedAt: Math.max(item.stepRace.startedAt, updatedAt) } };
    }),
  };
}

function mergeChallenge(left: ChallengeItem, right: ChallengeItem): ChallengeItem {
  if (left.deleted || right.deleted) return left.deleted ? left : right;
  const newer = left.updatedAt >= right.updatedAt ? left : right;
  const a = left.stepRace, b = right.stepRace;
  if (a && b) {
    if (a.startedAt !== b.startedAt || a.endsAt !== b.endsAt) return newer;
    const entries: StepRace["entries"] = {};
    const closedAt = Math.min(a.closedAt ?? Infinity, b.closedAt ?? Infinity);
    for (const seat of seats) {
      // Closing freezes the shared snapshot. A withdrawal may still remove a total.
      for (const source of [a, b]) {
        const entry = source.entries[seat];
        if (!entry || (Number.isFinite(closedAt) && source.closedAt !== closedAt && entry.total !== undefined)) continue;
        const prev = entries[seat];
        if (!prev || entry.measuredAt > prev.measuredAt ||
            entry.measuredAt === prev.measuredAt && (entry.total ?? -1) < (prev.total ?? -1)) entries[seat] = entry;
      }
    }
    return { ...newer, stepRace: { ...a, entries, closedAt: Number.isFinite(closedAt) ? closedAt : undefined } };
  }
  if (a || b) return a ? left : right;
  if (left.scoreResetAt !== right.scoreResetAt) return (left.scoreResetAt ?? 0) > (right.scoreResetAt ?? 0) ? left : right;
  if (!left.scoreChangedAt && !right.scoreChangedAt) return newer;
  const scores = zero(), scoreChangedAt = zero();
  for (const seat of seats) {
    const l = left.scoreChangedAt?.[seat] ?? left.updatedAt;
    const r = right.scoreChangedAt?.[seat] ?? right.updatedAt;
    scores[seat] = l === r ? Math.max(left.scores[seat], right.scores[seat]) : l > r ? left.scores[seat] : right.scores[seat];
    scoreChangedAt[seat] = Math.max(l, r);
  }
  // Both phones may have reached the target before receiving the other's last tap.
  if (seats.every(seat => scores[seat] === newer.targetScore) && scoreChangedAt.adil !== scoreChangedAt.sevgi)
    scores[scoreChangedAt.adil > scoreChangedAt.sevgi ? "adil" : "sevgi"]--;
  return { ...newer, scores, scoreChangedAt };
}

export function mergeGameScores(local: CoupleAppState, remote: CoupleAppState) {
  const seasons = orderedSeasons([...(local.scoreSeasons ?? []), ...(remote.scoreSeasons ?? [])]);
  const since = seasons[0]?.updatedAt ?? 0;
  const bonusPoints = zero();
  const byId = new Map<string, ChallengeItem>();
  const latestFirst = orderedSeasons(local.scoreSeasons)[0]?.id === seasons[0]?.id ? [local, remote] : [remote, local];
  for (const state of latestFirst) {
    const sameSeason = !since || orderedSeasons(state.scoreSeasons)[0]?.id === seasons[0].id;
    if (sameSeason) for (const seat of seats) bonusPoints[seat] = Math.max(bonusPoints[seat], state.bonusPoints?.[seat] ?? 0);
    for (let item of state.challenges ?? []) {
      const prev = byId.get(item.id);
      if (!sameSeason && !item.deleted) {
        if (!item.stepRace) {
          if (prev) continue;
          item = { ...item, scores: zero(), scoreResetAt: since, scoreChangedAt: undefined, updatedAt: since };
        } else if (!item.stepRace.closedAt && !prev) {
          item = { ...item, stepRace: { ...item.stepRace, closedAt: Math.max(since, item.stepRace.startedAt) } };
        }
      }
      byId.set(item.id, prev ? mergeChallenge(prev, item) : item);
    }
  }
  // Concurrent starts converge on the first race. A phone only shares with its own opted-in race.
  const walks = [...byId.values()].filter(c => !c.deleted && c.stepRace && !c.stepRace.closedAt)
    .sort((x, y) => x.stepRace!.startedAt - y.stepRace!.startedAt || x.id.localeCompare(y.id, "en"));
  let end = 0;
  for (const walk of walks) {
    if (walk.stepRace!.startedAt < end) byId.set(walk.id, { ...walk, deleted: true, stepRace: { ...walk.stepRace!, entries: {} } });
    else end = walk.stepRace!.endsAt;
  }
  return { challenges: [...byId.values()], bonusPoints, ...(seasons.length ? { scoreSeasons: seasons } : {}) };
}
