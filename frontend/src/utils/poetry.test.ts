import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_POEM_LENGTH,
  POEM_MARKER,
  isPoemText,
  parsePoem,
  serializePoem,
} from "./poetry";

describe("poetry notes", () => {
  it("dizeleri, bos satirlari, Turkceyi ve tirnaklari veri kaybi olmadan tasir", () => {
    const poem = {
      title: "İki pencere",
      body: 'Bir gülüş, bir ışık.\n\n"İyi ki biz", der akşam.',
      poet: "Adil",
    };
    const stored = serializePoem(poem);
    assert.equal(stored.startsWith(POEM_MARKER), true);
    assert.deepEqual(parsePoem(stored), poem);
    assert.equal(isPoemText(stored), true);
  });

  it("istege bagli baslik ve sair olmadan gecerli siir saklar", () => {
    assert.deepEqual(
      parsePoem(
        serializePoem({
          title: "",
          body: "  İlk dize\r\nİkinci dize  ",
          poet: "",
        }),
      ),
      {
        title: "",
        body: "İlk dize\nİkinci dize",
        poet: "",
      },
    );
    assert.doesNotThrow(() =>
      serializePoem({ title: "", body: "a".repeat(MAX_POEM_LENGTH), poet: "" }),
    );
  });

  it("normal notlari siir olarak yorumlamaz ve bozuk payload'i arayuze gecirmez", () => {
    for (const value of [
      null,
      "Bugün seni düşündüm.",
      "Not içinde [şiir]\n geçiyor.",
      POEM_MARKER + "bozuk",
      POEM_MARKER + "[]",
      POEM_MARKER +
        JSON.stringify({ version: 2, title: "", body: "Dize", poet: "" }),
      POEM_MARKER +
        JSON.stringify({ version: 1, title: "", body: {}, poet: "" }),
    ]) {
      assert.equal(parsePoem(value), null);
    }
    assert.equal(isPoemText(POEM_MARKER + "bozuk"), true);
  });

  it("bos ve asiri uzun siirleri sessizce kesmek yerine reddeder", () => {
    assert.throws(() => serializePoem({ title: "", body: " \n ", poet: "" }));
    assert.throws(() =>
      serializePoem({
        title: "",
        body: "a".repeat(MAX_POEM_LENGTH + 1),
        poet: "",
      }),
    );
    assert.throws(() =>
      serializePoem({ title: "a".repeat(81), body: "Dize", poet: "" }),
    );
    assert.throws(() =>
      serializePoem({ title: "", body: "Dize", poet: "a".repeat(81) }),
    );
  });
});
