import type { PartnerId, QuizRound } from "@shared/types";
import type { QuizPromptTemplate } from "../constants/quizQuestions";

const normalized = (text: string) => text.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");

export const REFLEX_WINDOW_MS = 10_000;

export function reflexResult(elapsed: number) {
  if (elapsed < 80) return "early";
  if (!Number.isFinite(elapsed) || elapsed >= REFLEX_WINDOW_MS) return "expired";
  return Math.round(elapsed);
}

/** A fresh question comes before a replay. Keep pending questions out of the deck. */
export function availableQuestions(templates: QuizPromptTemplate[], rounds: QuizRound[], me: PartnerId) {
  const asked = new Map<string, number>();
  const pending = new Set<string>();
  for (const round of rounds) {
    if (round.author !== me) continue;
    const key = normalized(round.question);
    if (!round.guessedAnswer) pending.add(key);
    else asked.set(key, Math.max(asked.get(key) ?? 0, round.updatedAt));
  }
  return templates.filter(item => !pending.has(normalized(item.question)))
    .sort((a, b) => (asked.get(normalized(a.question)) ?? 0) - (asked.get(normalized(b.question)) ?? 0));
}

export function quizDraftError(question: string, answers: string[], pending: QuizRound[]) {
  const key = normalized(question);
  if (!key) return "Bir soru yaz.";
  if (pending.some(round => normalized(round.question) === key)) return "Bu soru zaten cevap bekliyor.";
  if (answers.length < 2 || answers.length > 4 || answers.some(answer => !answer.trim())) return "En az iki seçenek yaz.";
  if (new Set(answers.map(normalized)).size !== answers.length) return "Seçenekler birbirinden farklı olmalı.";
  return null;
}

/** Each task appears once per deck, including when two rounds meet. */
export function drawTask<T>(tasks: readonly T[], seen: readonly T[], random = Math.random): T[] {
  if (!tasks.length) return [];
  const remaining = tasks.filter(task => !seen.includes(task));
  const pool = remaining.length ? remaining : tasks.filter(task => tasks.length === 1 || task !== seen.at(-1));
  const next = pool[Math.floor(random() * pool.length)];
  return remaining.length ? [...seen, next] : [next];
}

export function wheelRotation(previous: number, index: number, sectors: number) {
  const stop = -(360 * index / sectors);
  return 360 * (Math.ceil((previous - stop) / 360) + 2) + stop;
}
