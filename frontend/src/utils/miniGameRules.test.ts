import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { QuizRound } from "@shared/types";
import { QUIZ_TEMPLATES, WHEEL_CHALLENGES } from "../constants/quizQuestions";
import { availableQuestions, drawTask, quizDraftError, reflexResult, wheelRotation } from "./miniGameRules";

describe("Beni tanı rounds", () => {
  const previous: QuizRound = {
    ...QUIZ_TEMPLATES[0], id: "round", author: "adil", updatedAt: 10, secretAnswer: QUIZ_TEMPLATES[0].options[0],
  };

  it("contains 24 distinct questions with four unique answers", () => {
    assert.equal(new Set(QUIZ_TEMPLATES.map(template => template.id)).size, 24);
    assert.equal(new Set(QUIZ_TEMPLATES.map(template => template.question)).size, 24);
    for (const template of QUIZ_TEMPLATES) {
      assert.equal(template.options.length, 4);
      assert.equal(quizDraftError(template.question, template.options, []), null);
    }
  });

  it("excludes pending questions only for their author and defers answered templates until fresh ones run out", () => {
    const open = availableQuestions(QUIZ_TEMPLATES, [previous], "adil");
    assert.equal(open.length, 23);
    assert.ok(!open.some(template => template.question === previous.question));
    assert.equal(availableQuestions(QUIZ_TEMPLATES, [previous], "sevgi").length, 24);
    const replay = availableQuestions(QUIZ_TEMPLATES, [{...previous, guessedAnswer: previous.secretAnswer}], "adil");
    assert.equal(replay.at(-1)?.question, previous.question);
    assert.equal(replay.length, 24);
  });

  it("requires 2 to 4 different answers, respects Turkish spelling and guards pending custom questions", () => {
    assert.equal(quizDraftError("Yaz mı kış mı?", ["yaz", "kış"], []), null);
    assert.ok(quizDraftError("  ", ["yaz", "kış"], []));
    assert.ok(quizDraftError("Neresi?", ["İZMİR", " izmir  "], []));
    assert.ok(quizDraftError("Neresi?", ["İzmir", "   "], []));
    assert.ok(quizDraftError("Hangisi?", ["1", "2", "3", "4", "5"], []));
    assert.ok(quizDraftError("  " + previous.question.toLocaleUpperCase("tr-TR"), ["evet", "hayır"], [previous]));
  });
});

describe("Görev çarkı", () => {
  const deck = WHEEL_CHALLENGES.flatMap(item => item.tasks);

  it("contains eight illustrated sectors and 24 unique plans without fake point awards", () => {
    assert.equal(new Set(WHEEL_CHALLENGES.map(item => item.icon)).size, 8);
    assert.equal(deck.length, 24);
    assert.equal(new Set(deck.map(item => item.title)).size, 24);
    assert.equal(new Set(deck.map(item => item.suggestionKey)).size, 24);
    for (const item of deck) {
      assert.ok(item.title && item.description);
      assert.doesNotMatch(item.description, /bonus|puan/i);
    }
  });

  it("never repeats a task before exhausting a deck or at the deck boundary", () => {
    let seen: typeof deck = [];
    for (let i = 0; i < 48; i++) {
      const next = drawTask(deck, seen, () => 0.99999);
      assert.notEqual(next.at(-1), seen.at(-1));
      assert.equal(next.length, (i % 24) + 1);
      assert.equal(new Set(next).size, next.length);
      seen = next;
    }
    assert.deepEqual(drawTask([], []), []);
    assert.deepEqual(drawTask(["single"], ["single"]), ["single"]);
  });

  it("turns at least twice clockwise and stops with the correct sector aligned to the pointer", () => {
    let rotation = 0;
    for (const index of [5, 2, 7, 7, 0, 3]) {
      const next = wheelRotation(rotation, index, 8);
      assert.ok(next - rotation >= 720);
      assert.equal((next + index * 45) % 360, 0);
      rotation = next;
    }
  });
});

describe("Refleks timing", () => {
  it("rejects anticipations and expired rounds rather than recording a manufactured score", () => {
    for (const time of [-1, 0, 25, 79.9]) assert.equal(reflexResult(time), "early");
    for (const time of [NaN, Infinity, 10_000, 25_000]) assert.equal(reflexResult(time), "expired");
    assert.equal(reflexResult(80), 80);
    assert.equal(reflexResult(246.8), 247);
  });
});
