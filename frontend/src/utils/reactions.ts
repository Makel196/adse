import type { LoveNoteItem, PartnerId, ReactionId } from "@shared/types";

export const REACTIONS: Record<ReactionId, { emoji: string; label: string }> = {
  love: { emoji: "❤️", label: "Kalp" },
  adore: { emoji: "😍", label: "Bayıldım" },
  touched: { emoji: "🥹", label: "Duygulandım" },
  hug: { emoji: "🤗", label: "Sarılıyorum" },
  laugh: { emoji: "😂", label: "Güldüm" },
  applause: { emoji: "👏", label: "Alkış" },
};
export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];
const seats = ["adil", "sevgi"] as const;

/** When the words last changed. A reaction moves updatedAt for syncing, but not this. */
export const noteWrittenAt = (note: LoveNoteItem) => note.writtenAt ?? note.updatedAt;

/** Stamps for a text edit. Notes without reactions keep the original record shape. */
export const stampWords = (at: number, note: LoveNoteItem) =>
  note.writtenAt === undefined ? { updatedAt: at } : { updatedAt: at, writtenAt: at };

/** Each person holds one reaction per note. Choosing it again takes it back. */
export function reactToNote(note: LoveNoteItem, partner: PartnerId, id: ReactionId, now: number): LoveNoteItem {
  if (note.deleted || !Object.hasOwn(REACTIONS, id)) return note;
  const previous = note.reactions?.[partner];
  const updatedAt = Math.max(now, note.updatedAt + 1);
  return {
    ...note, updatedAt, writtenAt: noteWrittenAt(note),
    reactions: { ...note.reactions, [partner]: { ...(previous?.id === id ? {} : { id }), at: updatedAt } },
  };
}

/** Words and each person's reaction merge separately, so a reaction never undoes an edit or a removal. */
export function mergeLoveNote(left: LoveNoteItem, right: LoveNoteItem): LoveNoteItem {
  const newer = right.updatedAt > left.updatedAt ? right : left;
  if (!left.reactions && !right.reactions) return newer;
  const older = newer === left ? right : left;
  // An older app version edits the text without knowing writtenAt, so updatedAt breaks a tie.
  const words = noteWrittenAt(older) > noteWrittenAt(newer) ? older : newer;
  const reactions: LoveNoteItem["reactions"] = {};
  let changed = words !== newer && (words.text !== newer.text || noteWrittenAt(words) !== noteWrittenAt(newer));
  for (const seat of seats) {
    const a = newer.reactions?.[seat], b = older.reactions?.[seat];
    const pick = b && (!a || b.at > a.at) ? b : a;
    if (pick) reactions[seat] = pick;
    if (pick !== a) changed = true;
  }
  const deleted = !!(left.deleted || right.deleted);
  if (deleted !== !!newer.deleted) changed = true;
  if (!changed) return newer;
  // The combined record is newer than both inputs, so every phone settles on it.
  return { ...words, reactions, writtenAt: noteWrittenAt(words), updatedAt: newer.updatedAt + 1, ...(deleted ? { deleted } : {}) };
}
