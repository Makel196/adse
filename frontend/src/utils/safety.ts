import type { LoveNoteItem, PartnerId } from "@shared/types";
import type { ReportReason } from "@/services/cloudService";
import { isMusicText } from "./music";
import { isPoemText, parsePoem } from "./poetry";

export const TERMS_VERSION = "2026-12-27";
const TERMS_KEY = "adse_terms_v1";
let acceptedNow = false;
export function termsAccepted(): boolean {
  if (acceptedNow) return true;
  try { return window.localStorage.getItem(TERMS_KEY) === TERMS_VERSION; } catch { return false; }
}
export function acceptTerms(): void {
  acceptedNow = true;
  try { window.localStorage.setItem(TERMS_KEY, TERMS_VERSION); } catch { /* Asked again on the next start. */ }
}

export const LEGAL_PAGES = { privacy: "./gizlilik.html", terms: "./sartlar.html", deletion: "./hesap-sil.html" } as const;

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "harassment", label: "Taciz veya hakaret" },
  { id: "threat", label: "Tehdit veya şiddet" },
  { id: "sexual", label: "İstenmeyen cinsel içerik" },
  { id: "self_harm", label: "Kendine zarar verme" },
  { id: "minor", label: "Çocuk güvenliği" },
  { id: "spam", label: "İstenmeyen içerik" },
  { id: "other", label: "Başka bir sorun" },
];

/** The other person's newest notes and poems, with a short name to recognize them. */
export function reportableNotes(notes: LoveNoteItem[], me: PartnerId): { id: string; label: string }[] {
  return notes.filter(note => !note.deleted && note.author !== me && !isMusicText(note.text))
    .sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50)
    .map(note => {
      const words = isPoemText(note.text) ? `Şiir: ${parsePoem(note.text)?.title || "Başlıksız"}` : note.text;
      const line = Array.from(words.replace(/\s+/g, " ").trim());
      return { id: note.id, label: line.length > 60 ? line.slice(0, 60).join("") + "…" : line.join("") };
    });
}

const REPORT_EVENT = "adse-report-note";
export const openReport = (noteId: string) => window.dispatchEvent(new CustomEvent(REPORT_EVENT, { detail: noteId }));
export function onOpenReport(open: (noteId: string) => void): () => void {
  const listener = (event: Event) => open(String((event as CustomEvent).detail));
  window.addEventListener(REPORT_EVENT, listener);
  return () => window.removeEventListener(REPORT_EVENT, listener);
}
