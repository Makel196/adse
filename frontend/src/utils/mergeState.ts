import type { CoupleAppState, PartnerId } from "@shared/types";
import {
  PERSONAL_DATES_VERSION,
  PERSONAL_RELATIONSHIP_START_DATE,
  PERSONAL_SPECIAL_DATES,
} from "../../../shared/constants/defaults";

type TimestampedEntity = {
  id: string;
  updatedAt: number;
};

function isRetiredSampleAnniversary(
  item: CoupleAppState["specialDates"][number],
): boolean {
  return (
    item.id === "spd-1" &&
    item.title === "Bizim Yıldönümümüz" &&
    item.date === "2025-06-14"
  );
}

/** Apply the dates supplied by Adil once, preserving every unrelated record. */
export function applyPersonalDatesMigration(
  state: CoupleAppState,
  now = Date.now(),
): CoupleAppState {
  if ((state.personalDatesVersion ?? 0) >= PERSONAL_DATES_VERSION) return state;
  const ids = new Set(PERSONAL_SPECIAL_DATES.map((item) => item.id));
  const updatedAt = Math.max(
    now,
    state.lastModifiedAt + 1,
    ...state.specialDates.map((item) => item.updatedAt + 1),
  );
  return {
    ...state,
    personalDatesVersion: PERSONAL_DATES_VERSION,
    relationshipStartDate: PERSONAL_RELATIONSHIP_START_DATE,
    specialDates: [
      ...state.specialDates
        .filter((item) => !ids.has(item.id))
        .map((item) =>
          isRetiredSampleAnniversary(item)
            ? { ...item, deleted: true, updatedAt }
            : item,
        ),
      ...PERSONAL_SPECIAL_DATES.map((item) => ({ ...item, updatedAt })),
    ],
    lastModifiedAt: updatedAt,
  };
}

/** Keep the relationship counter and its annual milestone on the same valid date. */
export function updateRelationshipDate(
  state: CoupleAppState,
  isoDate: string,
  now = Date.now(),
): CoupleAppState {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  const today = new Date(now);
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(isoDate) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== isoDate ||
    isoDate > todayIso
  ) {
    throw new Error(
      "Geçmişten veya bugünden geçerli bir başlangıç tarihi seç.",
    );
  }
  const updatedAt = Math.max(now, state.lastModifiedAt + 1);
  return {
    ...state,
    relationshipStartDate: isoDate,
    specialDates: state.specialDates.map((item) =>
      item.id === "milestone-relationship"
        ? {
            ...item,
            date: isoDate,
            updatedAt: Math.max(updatedAt, item.updatedAt + 1),
          }
        : item,
    ),
    lastModifiedAt: updatedAt,
  };
}

/** Restore saved collections as-is; sample items are only for a brand-new device. */
export function restoreAppState(
  defaults: CoupleAppState,
  stored: CoupleAppState | null,
): CoupleAppState {
  if (!stored) return defaults;
  return applyPersonalDatesMigration({
    ...defaults,
    ...stored,
    personalDatesVersion: stored.personalDatesVersion ?? 0,
    partnerStatuses: { ...defaults.partnerStatuses, ...stored.partnerStatuses },
    movies: stored.movies ?? [],
    savingEntries: stored.savingEntries ?? [],
    savingGoals: stored.savingGoals ?? [],
    monthlyTargets: stored.monthlyTargets ?? {},
    challenges: stored.challenges ?? [],
    reflexRecords: stored.reflexRecords ?? {},
    quizRounds: stored.quizRounds ?? [],
    bonusPoints: {
      adil: stored.bonusPoints?.adil ?? 0,
      sevgi: stored.bonusPoints?.sevgi ?? 0,
    },
    places: stored.places ?? [],
    foods: stored.foods ?? [],
    activities: stored.activities ?? [],
    specialDates: stored.specialDates ?? [],
    loveNotes: stored.loveNotes ?? [],
  });
}

function mergeCollectionById<T extends TimestampedEntity>(
  local: T[],
  remote: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt > existing.updatedAt) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/** Öğe bazında en güncel kaydı korur; aynı öğedeki değişiklikler son yazan kazanır. */
export function mergeAppState(
  local: CoupleAppState,
  remote: CoupleAppState,
): CoupleAppState {
  const partners: PartnerId[] = ["adil", "sevgi"];

  const partnerStatuses = { ...local.partnerStatuses };
  for (const partner of partners) {
    const l = local.partnerStatuses[partner];
    const r = remote.partnerStatuses?.[partner];
    if (r && (!l || r.updatedAt > l.updatedAt)) {
      partnerStatuses[partner] = r;
    }
  }

  const monthlyTargets = { ...local.monthlyTargets };
  for (const [key, rTarget] of Object.entries(remote.monthlyTargets ?? {})) {
    const lTarget = monthlyTargets[key];
    if (!lTarget || rTarget.updatedAt > lTarget.updatedAt) {
      monthlyTargets[key] = rTarget;
    }
  }

  const reflexRecords = { ...local.reflexRecords };
  for (const partner of partners) {
    const lRec = local.reflexRecords?.[partner];
    const rRec = remote.reflexRecords?.[partner];
    if (rRec && (!lRec || rRec.updatedAt > lRec.updatedAt)) {
      reflexRecords[partner] = rRec;
    }
  }

  const bonusPoints: Record<PartnerId, number> = {
    adil: Math.max(local.bonusPoints?.adil ?? 0, remote.bonusPoints?.adil ?? 0),
    sevgi: Math.max(
      local.bonusPoints?.sevgi ?? 0,
      remote.bonusPoints?.sevgi ?? 0,
    ),
  };

  const localDatesVersion = local.personalDatesVersion ?? 0;
  const remoteDatesVersion = remote.personalDatesVersion ?? 0;
  const relationshipStartDate =
    remoteDatesVersion > localDatesVersion
      ? remote.relationshipStartDate
      : localDatesVersion > remoteDatesVersion
        ? local.relationshipStartDate
        : remote.lastModifiedAt > local.lastModifiedAt &&
            remote.relationshipStartDate
          ? remote.relationshipStartDate
          : local.relationshipStartDate;

  const personalDatesVersion = Math.max(localDatesVersion, remoteDatesVersion);
  const specialDates = mergeCollectionById(
    local.specialDates,
    remote.specialDates ?? [],
  ).map((item) =>
    personalDatesVersion >= PERSONAL_DATES_VERSION &&
    !item.deleted &&
    isRetiredSampleAnniversary(item)
      ? { ...item, deleted: true }
      : item,
  );

  return {
    version: Math.max(local.version, remote.version ?? 1),
    personalDatesVersion,
    relationshipStartDate,
    partnerStatuses,
    movies: mergeCollectionById(local.movies, remote.movies ?? []),
    savingEntries: mergeCollectionById(
      local.savingEntries,
      remote.savingEntries ?? [],
    ),
    savingGoals: mergeCollectionById(
      local.savingGoals,
      remote.savingGoals ?? [],
    ),
    monthlyTargets,
    challenges: mergeCollectionById(local.challenges, remote.challenges ?? []),
    reflexRecords,
    quizRounds: mergeCollectionById(
      local.quizRounds ?? [],
      remote.quizRounds ?? [],
    ),
    bonusPoints,
    places: mergeCollectionById(local.places, remote.places ?? []),
    foods: mergeCollectionById(local.foods, remote.foods ?? []),
    activities: mergeCollectionById(local.activities, remote.activities ?? []),
    specialDates,
    loveNotes: mergeCollectionById(local.loveNotes, remote.loveNotes ?? []),
    lastModifiedAt: Math.max(local.lastModifiedAt, remote.lastModifiedAt ?? 0),
  };
}
