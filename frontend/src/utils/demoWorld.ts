import { createInitialAppState } from "../../../shared/constants/defaults";
import type { CoupleAppState, PartnerId } from "@shared/types";
import type { CloudPresence, CloudRoom, CloudUser } from "./cloudProtocol";

/** Not a UUID, so the server would refuse it even if a request ever slipped through. */
export const DEMO_ROOM_ID = "ornek-dunya";
export const DEMO_USER: CloudUser = { id: "ornek-ada", email: null, isAnonymous: true };
export const DEMO_REFUSAL = "Burası örnek dünya, hiçbir şey gönderilmez. Bunun için kendi dünyanı kur.";

const DAY = 86_400_000;
const localDay = (time: number) => {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export function createDemoRoom(now = Date.now()): CloudRoom {
  const member = (userId: string, partner: PartnerId, seen: number, active: boolean) => ({
    userId, partner, lastSeenAt: new Date(now - seen).toISOString(), activeUntil: active ? new Date(now + DAY).toISOString() : null,
  });
  return {
    id: DEMO_ROOM_ID, partner: "adil", revision: 1, serverNow: new Date(now).toISOString(),
    members: [member(DEMO_USER.id, "adil", 0, true), member("ornek-deniz", "sevgi", 300_000, false)],
  };
}
export function createDemoPresence(now = Date.now()): CloudPresence {
  return {
    connection: "connected",
    partners: {
      adil: { status: "online", lastSeenAt: new Date(now).toISOString() },
      sevgi: { status: "offline", lastSeenAt: new Date(now - 300_000).toISOString() },
    },
  };
}

/** Invented records for looking around; they live in memory and vanish with the example world. */
export function createDemoState(now = Date.now()): CoupleAppState {
  const at = now - 900_000;
  const day = (back: number) => localDay(now - back * DAY);
  const month = localDay(now).slice(0, 7);
  return {
    ...createInitialAppState(),
    partnerProfiles: { adil: { name: "Ada", updatedAt: at }, sevgi: { name: "Deniz", updatedAt: at } },
    relationshipStartDate: day(927),
    partnerStatuses: {
      adil: { mood: "mutlu", message: "Akşam film var!", updatedAt: at },
      sevgi: { mood: "sakin", message: "Çay hazır", updatedAt: at },
    },
    movies: [
      { id: "ornek-film-1", title: "Pazar gecesi filmi", mediaType: "film", genre: "Romantik", status: "watchlist", addedBy: "sevgi", note: "", ratings: {}, updatedAt: at },
      { id: "ornek-film-2", title: "Uzay belgeseli", mediaType: "belgesel", genre: "Belgesel", status: "watching", addedBy: "adil", note: "", ratings: {}, updatedAt: at },
      { id: "ornek-film-3", title: "İlk filmimiz", mediaType: "film", genre: "Komedi", status: "watched", addedBy: "sevgi", note: "", ratings: { adil: 5, sevgi: 4 }, updatedAt: at },
    ],
    savingGoals: [{ id: "ornek-hedef", title: "Kapadokya tatili", targetAmount: 30000, icon: "travel", accent: "#B83F60", updatedAt: at }],
    savingEntries: [
      { id: "ornek-birikim-1", amount: 4500, currency: "TRY", monthKey: month, addedBy: "adil", note: "Ay başı", goalId: "ornek-hedef", createdAt: day(0), updatedAt: at },
      { id: "ornek-birikim-2", amount: 6000, currency: "TRY", monthKey: month, addedBy: "sevgi", note: "Tatil için", goalId: "ornek-hedef", createdAt: day(0), updatedAt: at },
      { id: "ornek-birikim-3", amount: 50, currency: "USD", monthKey: month, addedBy: "adil", note: "Yol parası", createdAt: day(0), updatedAt: at },
    ],
    monthlyTargets: { [month]: { monthKey: month, amount: 15000, updatedAt: at } },
    challenges: [{
      id: "ornek-yaris", title: "Hafta sonu yürüyüşü", description: "", icon: "steps", scores: { adil: 0, sevgi: 0 }, targetScore: 1, createdBy: "adil", updatedAt: at,
      stepRace: { startedAt: now - DAY, endsAt: now + 2 * DAY, entries: { adil: { manual: 12480, measuredAt: at }, sevgi: { manual: 13150, measuredAt: at } } },
    }],
    bonusPoints: { adil: 3, sevgi: 4 },
    places: [{ id: "ornek-yer", name: "Göl kenarı", city: "Bolu", category: "doga", visited: false, addedBy: "adil", note: "Sonbaharda gidelim", updatedAt: at }],
    specialDates: [{ id: "ornek-gun", title: "Yıl dönümü", date: day(927), repeatYearly: true, icon: "heart", updatedAt: at }],
    loveNotes: [{ id: "ornek-not", author: "sevgi", text: "Bugün yağmur yağdı, aklıma ilk gün geldi.", createdAt: day(0), writtenAt: at, updatedAt: at, reactions: { adil: { id: "touched", at } } }],
    lastModifiedAt: at,
  };
}
