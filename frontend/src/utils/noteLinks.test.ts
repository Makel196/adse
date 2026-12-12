import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitNoteLinks } from "./noteLinks";

describe("movie note links", () => {
  it("preserves note text, line breaks and multiple secure links", () => {
    const note = "Fragman: https://example.com/watch?v=12&lang=tr\nBirlikte: www.example.org/film.";
    const parts = splitNoteLinks(note);
    assert.equal(parts.map(part => part.text).join(""), note);
    assert.deepEqual(parts.filter(part => part.href).map(part => part.href), ["https://example.com/watch?v=12&lang=tr", "https://www.example.org/film"]);
  });
  it("keeps sentence punctuation outside links and balances path parentheses", () => {
    for (const [note, expected] of [
      ["(https://example.com/title).", "https://example.com/title"],
      ["https://example.com/Film_(2025).", "https://example.com/Film_(2025)"],
      ["Bak: https://example.com/film,", "https://example.com/film"],
      ["‘https://example.com/film’", "https://example.com/film"],
      ["Fragman:https://example.com/film", "https://example.com/film"],
      ["Bak: (https://example.com/film!)]", "https://example.com/film"],
      ["https://example.com/?filter[]=film", "https://example.com/?filter[]=film"],
    ]) {
      const parts = splitNoteLinks(note);
      assert.equal(parts.map(part => part.text).join(""), note);
      assert.equal(parts.find(part => part.href)?.href, expected);
    }
  });
  it("handles uppercase and Unicode addresses through URL parsing", () => {
    assert.equal(splitNoteLinks("HTTPS://EXAMPLE.COM/film")[0].href, "https://example.com/film");
    assert.equal(splitNoteLinks("www.örnek.com/film")[0].href, new URL("https://www.örnek.com/film").href);
  });
  it("leaves unsafe schemes, credentials, embedded URLs and malformed addresses as text", () => {
    for (const note of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "file:///etc/passwd", "http://example.com", "https://user:secret@example.com/watch", "https://", "https://[invalid", "mail@www.example.com", "ftp://www.example.com", "ahttps://example.com"]) {
      assert.deepEqual(splitNoteLinks(note), [{ text: note }]);
    }
  });
  it("keeps markup as plain text while linkifying only its address", () => {
    const text = '<img src=x onerror=alert(1)> https://example.com/film';
    assert.equal(splitNoteLinks(text).map(part => part.text).join(""), text);
    assert.equal(splitNoteLinks(text).filter(part => part.href).length, 1);
    assert.deepEqual(splitNoteLinks("Sadece bir not."), [{ text: "Sadece bir not." }]);
  });
});
