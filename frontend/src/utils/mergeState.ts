import type { CoupleAppState, PartnerId } from "@shared/types";

type TimestampedEntity = {
  id: string;
  updatedAt: number;
};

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

/** İki telefon aynı anda çevrimdışı değişiklik yapsa bile öğe bazında en güncel kaydı korur. */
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
    sevgi: Math.max(local.bonusPoints?.sevgi ?? 0, remote.bonusPoints?.sevgi ?? 0),
  };

  const relationshipStartDate =
    remote.lastModifiedAt > local.lastModifiedAt && remote.relationshipStartDate
      ? remote.relationshipStartDate
      : local.relationshipStartDate;

  return {
    version: Math.max(local.version, remote.version ?? 1),
    relationshipStartDate,
    partnerStatuses,
    movies: mergeCollectionById(local.movies, remote.movies ?? []),
    savingEntries: mergeCollectionById(local.savingEntries, remote.savingEntries ?? []),
    savingGoals: mergeCollectionById(local.savingGoals, remote.savingGoals ?? []),
    monthlyTargets,
    challenges: mergeCollectionById(local.challenges, remote.challenges ?? []),
    reflexRecords,
    quizRounds: mergeCollectionById(local.quizRounds ?? [], remote.quizRounds ?? []),
    bonusPoints,
    places: mergeCollectionById(local.places, remote.places ?? []),
    foods: mergeCollectionById(local.foods, remote.foods ?? []),
    activities: mergeCollectionById(local.activities, remote.activities ?? []),
    specialDates: mergeCollectionById(local.specialDates, remote.specialDates ?? []),
    loveNotes: mergeCollectionById(local.loveNotes, remote.loveNotes ?? []),
    lastModifiedAt: Math.max(local.lastModifiedAt, remote.lastModifiedAt ?? 0),
  };
}
