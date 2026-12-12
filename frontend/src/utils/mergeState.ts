import type { CoupleAppState, PartnerId, PartnerProfile } from "@shared/types";
import {
  DEFAULT_ACTIVITIES,
  LEGACY_DEFAULT_CHALLENGES,
  LEGACY_STARTER_TIMESTAMP,
  PERSONAL_DATES_VERSION,
  PERSONAL_RELATIONSHIP_START_DATE,
  PERSONAL_SPECIAL_DATES,
} from "../../../shared/constants/defaults";

type TimestampedEntity = {
  id: string;
  updatedAt: number;
};

/** Old personal builds had no profiles. Recognize their dates without changing them. */
function restoredProfiles(state: CoupleAppState): Record<PartnerId, PartnerProfile> {
  if (state.partnerProfiles) return state.partnerProfiles;
  const personalFingerprints = PERSONAL_SPECIAL_DATES.filter((known) =>
    (state.specialDates ?? []).some((item) => item.id === known.id && item.title === known.title && item.date === known.date),
  );
  const personal = (state.personalDatesVersion ?? 0) >= PERSONAL_DATES_VERSION && personalFingerprints.length >= 2;
  return {
    adil: { name: personal ? "Adil" : "", updatedAt: 0 },
    sevgi: { name: personal ? "Sevgi" : "", updatedAt: 0 },
  };
}

function mergeProfiles(local: CoupleAppState, remote: CoupleAppState): Record<PartnerId, PartnerProfile> {
  const left = restoredProfiles(local);
  const right = restoredProfiles(remote);
  const merged = { ...left };
  for (const id of ["adil", "sevgi"] as const) {
    const l = left[id];
    const r = right[id];
    // Blank compatibility defaults never erase an entered name, even with a newer document timestamp.
    if (r.name.trim() && (!l.name.trim() || r.updatedAt > l.updatedAt ||
      (r.updatedAt === l.updatedAt && r.name > l.name))) merged[id] = r;
  }
  return merged;
}

const starterChallengeScores = [
  { adil: 4, sevgi: 5 }, { adil: 3, sevgi: 3 }, { adil: 2, sevgi: 1 },
];
const starterChallenges = LEGACY_DEFAULT_CHALLENGES.flatMap((item, index) => [
  item, { ...item, scores: starterChallengeScores[index] },
]);
// Match stable content as well as the original timestamp; generated day/month fields varied by install.
const starterRecords = {
  movies: [
    { id: "mov-1", title: "Before Sunrise", mediaType: "film", genre: "Romantik / Dram", status: "watchlist", addedBy: "sevgi", note: "Viyana sokaklarında sabaha kadar yürüyüş hissi", ratings: {} },
    { id: "mov-2", title: "About Time", mediaType: "film", genre: "Romantik / Fantastik", status: "watched", addedBy: "adil", note: "Her anın kıymetini hatırlatan sıcacık film", ratings: { adil: 5, sevgi: 5 } },
    { id: "mov-3", title: "Your Name (Kimi no Na wa)", mediaType: "anime", genre: "Animasyon / Romantik", status: "watchlist", addedBy: "adil", note: "Görselleri ve müzikleri için battaniye altı seçimi", ratings: {} },
  ],
  savingEntries: [
    { id: "sav-1", amount: 1500, addedBy: "adil", note: "Tatil kumbarasına ilk adım", goalId: "goal-1" },
    { id: "sav-2", amount: 1250, addedBy: "sevgi", note: "Kahve bütçesinden artanlar", goalId: "goal-1" },
  ],
  savingGoals: [
    { id: "goal-1", title: "Yaz Tatili Kaçamağı", targetAmount: 25000, icon: "compass", accent: "#315EF5" },
    { id: "goal-2", title: "Ortak Polaroid & Anı Kutusu", targetAmount: 4500, icon: "camera", accent: "#FF765C" },
  ],
  places: [
    { id: "plc-1", name: "Kapadokya Balon Vadisi", city: "Nevşehir", category: "tatil", visited: false, addedBy: "sevgi", note: "Gün doğumunda kahve ve balon manzarası" },
    { id: "plc-2", name: "Moda Sahil & Gün Batımı", city: "İstanbul", category: "manzara", visited: false, addedBy: "adil", note: "Termos kahve + dondurma yürüyüşü" },
    { id: "plc-3", name: "Şirince Taş Sokaklar", city: "İzmir", category: "kafe", visited: false, addedBy: "sevgi", note: "Kumda kahve ve manzaralı kahvaltı" },
  ],
  foods: [
    { id: "fod-1", name: "San Sebastian Cheesecake", placeName: "Butik Pastane Keşfi", category: "tatli", tried: false, addedBy: "sevgi", ratings: {}, note: "Belçika çikolata soslu olanından!" },
    { id: "fod-2", name: "Odun Ateşinde Napoliten Pizza", placeName: "Mahalle Pizzacısı", category: "aksam", tried: false, addedBy: "adil", ratings: {}, note: "Bir Margarita bir Trüflü paylaşmalı" },
    { id: "fod-3", name: "Ev Yapımı Tiramisu Gecesi", placeName: "Bizim Mutfak", category: "evde", tried: false, addedBy: "adil", ratings: {}, note: "Cumartesi akşamı birlikte yapacağız" },
  ],
  specialDates: [
    { id: "spd-2", title: "Sevgililer Günü Planı", date: "2027-02-14", repeatYearly: true, icon: "gift" },
  ],
  loveNotes: [
    { id: "not-1", author: "adil", text: "İkimizin ortak dünyasına hoş geldin Sevgi, her hayalimizi buraya ekleyelim." },
    { id: "not-2", author: "sevgi", text: "Bu ay kumbara hedefimizi geçip kendimize tatlı ısmarlayalım!" },
  ],
};

function sameValue(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (!actual || !expected || typeof actual !== "object" || typeof expected !== "object") return false;
  const a = actual as Record<string, unknown>;
  const b = expected as Record<string, unknown>;
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(b).every((key) => sameValue(a[key], b[key]));
}

function matchesFields(record: object, fingerprint: object): boolean {
  return Object.entries(fingerprint).every(([key, value]) =>
    sameValue((record as Record<string, unknown>)[key], value));
}

/** Retire only untouched old examples; deterministic tombstones survive older cloud snapshots. */
export function removeUntouchedStarterContent(state: CoupleAppState): CoupleAppState {
  let changed = false;
  const updatedAt = LEGACY_STARTER_TIMESTAMP + 1;
  function retire<T extends TimestampedEntity & { deleted?: boolean }>(records: T[], samples: readonly object[]): T[] {
    return records.map((item) => {
      if (item.deleted || item.updatedAt !== LEGACY_STARTER_TIMESTAMP ||
        !samples.some((sample) => matchesFields(item, sample))) return item;
      changed = true;
      return { ...item, deleted: true, updatedAt };
    });
  }
  const activities = retire(state.activities, DEFAULT_ACTIVITIES.map((item) => ({ ...item, completedAt: undefined })));
  const challenges = retire(state.challenges, starterChallenges);
  const movies = retire(state.movies, starterRecords.movies);
  const savingEntries = retire(state.savingEntries, starterRecords.savingEntries);
  const savingGoals = retire(state.savingGoals, starterRecords.savingGoals);
  const places = retire(state.places, starterRecords.places);
  const foods = retire(state.foods, starterRecords.foods);
  const specialDates = retire(state.specialDates, starterRecords.specialDates);
  const loveNotes = retire(state.loveNotes, starterRecords.loveNotes);
  const monthlyTargets = { ...state.monthlyTargets };
  for (const [month, item] of Object.entries(monthlyTargets)) {
    if (item.updatedAt === LEGACY_STARTER_TIMESTAMP && item.amount === 5000) {
      monthlyTargets[month] = { ...item, amount: 0, updatedAt };
      changed = true;
    }
  }
  const partnerStatuses = { ...state.partnerStatuses };
  for (const partner of ["adil", "sevgi"] as const) {
    const item = partnerStatuses[partner];
    const message = partner === "adil" ? "Akşam film seçelim mi?" : "Listeye yeni tatlı mekanı ekledim!";
    const mood = partner === "adil" ? "ozledim" : "mutlu";
    if (item.updatedAt === LEGACY_STARTER_TIMESTAMP && item.message === message && item.mood === mood) {
      partnerStatuses[partner] = { mood: "sakin", message: "", updatedAt };
      changed = true;
    }
  }
  return changed ? {
    ...state, activities, challenges, movies, savingEntries, savingGoals,
    places, foods, specialDates, loveNotes, monthlyTargets, partnerStatuses,
    lastModifiedAt: Math.max(state.lastModifiedAt, updatedAt),
  } : state;
}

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
    specialDates: state.specialDates.some((item) => item.id === "milestone-relationship")
      ? state.specialDates.map((item) =>
      item.id === "milestone-relationship"
        ? {
            ...item,
            date: isoDate,
            deleted: false,
            updatedAt: Math.max(updatedAt, item.updatedAt + 1),
          }
        : item,
      )
      : [...state.specialDates, {
          id: "milestone-relationship", title: "Hikâyemizin başlangıcı", date: isoDate,
          repeatYearly: true, icon: "heart", updatedAt,
        }],
    lastModifiedAt: updatedAt,
  };
}

/** Restore the saved world's own dates and collections; new worlds stay neutral. */
export function restoreAppState(
  defaults: CoupleAppState,
  stored: CoupleAppState | null,
): CoupleAppState {
  if (!stored) return defaults;
  return removeUntouchedStarterContent({
    ...defaults,
    ...stored,
    personalDatesVersion: stored.personalDatesVersion ?? 0,
    partnerProfiles: restoredProfiles(stored),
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
    remote.relationshipStartDate && (!local.relationshipStartDate || remote.lastModifiedAt > local.lastModifiedAt)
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

  return removeUntouchedStarterContent({
    version: Math.max(local.version, remote.version ?? 1),
    personalDatesVersion,
    partnerProfiles: mergeProfiles(local, remote),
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
  });
}
