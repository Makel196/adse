import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { getInteractionSound } from "./soundInteraction";
import { SOUND_CUES } from "./soundTheme";

/** The fixture implements only DOM selector/ancestry operations used by the classifier. */
class ElementFixture extends EventTarget {
  parentElement: ElementFixture | null = null;
  children: ElementFixture[] = [];
  constructor(readonly tag: string, readonly attributes: Record<string, string> = {}, parent?: ElementFixture) {
    super();
    if (parent) {
      this.parentElement = parent;
      parent.children.push(this);
    }
  }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  contains(node: ElementFixture): boolean { return node === this || !!node.parentElement && this.contains(node.parentElement); }
  private disabled(): boolean {
    if (!["button", "input", "select", "textarea", "fieldset"].includes(this.tag)) return false;
    if (this.getAttribute("disabled") !== null) return true;
    for (let ancestor = this.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.tag !== "fieldset" || ancestor.getAttribute("disabled") === null) continue;
      const legend = ancestor.children.find((child) => child.tag === "legend");
      if (!legend?.contains(this)) return true;
    }
    return false;
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const value = part.trim();
      if (value === ":disabled") return this.disabled();
      const match = /^([a-z]+)?(?:\[([\w-]+)(?:='([^']*)')?\])?$/.exec(value);
      assert.ok(match, `Fixture does not support selector ${value}`);
      if (match[1] && match[1] !== this.tag) return false;
      if (!match[2]) return true;
      const attribute = this.getAttribute(match[2]);
      return match[3] === undefined ? attribute !== null : attribute === match[3];
    });
  }
  closest(selector: string): ElementFixture | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
}

describe("semantic interaction sounds", () => {
  const originalElement = Object.getOwnPropertyDescriptor(globalThis, "Element");
  before(() => { Object.defineProperty(globalThis, "Element", { configurable: true, value: ElementFixture }); });
  after(() => {
    if (originalElement) Object.defineProperty(globalThis, "Element", originalElement);
    else Reflect.deleteProperty(globalThis, "Element");
  });

  it("resolves a nested SVG path to its nearest button and returns one cue", () => {
    const outer = new ElementFixture("div", { role: "button", "data-sound": "heart" });
    const button = new ElementFixture("button", { "data-sound": "success" }, outer);
    const svg = new ElementFixture("svg", {}, button);
    const path = new ElementFixture("path", {}, svg);
    assert.equal(getInteractionSound(path), "success");
    assert.equal(getInteractionSound(button), "success");
  });

  it("covers native/squircle buttons, links, summary and semantic ARIA controls", () => {
    const controls = [
      new ElementFixture("button", { class: "squircle" }),
      new ElementFixture("a", { href: "https://example.com" }),
      new ElementFixture("summary"),
      ...["button", "tab", "switch", "menuitem", "checkbox", "radio"].map((role) => new ElementFixture("div", { role })),
      ...["button", "submit", "reset", "checkbox", "radio", "BUTTON"].map((type) => new ElementFixture("input", { type })),
    ];
    for (const control of controls) assert.equal(getInteractionSound(control), "tap");
  });

  it("ignores non-controls and text, range, select and textarea interactions inside a control", () => {
    assert.equal(getInteractionSound(null), null);
    assert.equal(getInteractionSound(new EventTarget()), null);
    for (const target of [new ElementFixture("span"), new ElementFixture("a")]) {
      assert.equal(getInteractionSound(target), null);
    }
    const parent = new ElementFixture("div", { role: "button" });
    for (const target of [
      new ElementFixture("input", {}, parent),
      ...["text", "email", "password", "number", "range", "file", "date"].map((type) => new ElementFixture("input", { type }, parent)),
      new ElementFixture("select", {}, parent),
      new ElementFixture("textarea", {}, parent),
    ]) assert.equal(getInteractionSound(target), null);
  });

  it("ignores disabled controls, including native fieldset disabling and its legend exception", () => {
    assert.equal(getInteractionSound(new ElementFixture("button", { disabled: "" })), null);
    const fieldset = new ElementFixture("fieldset", { disabled: "" });
    const disabledButton = new ElementFixture("button", {}, fieldset);
    assert.equal(getInteractionSound(new ElementFixture("path", {}, disabledButton)), null);
    const legend = new ElementFixture("legend", {}, fieldset);
    assert.equal(getInteractionSound(new ElementFixture("button", {}, legend)), "tap");
  });

  it("honors opt-out, aria-disabled, inert and hidden ancestors", () => {
    for (const attributes of [{ "data-sound": "off" }, { "aria-disabled": "true" }, { inert: "" }, { hidden: "" }]) {
      const panel = new ElementFixture("section", attributes);
      const button = new ElementFixture("button", { "data-sound": "heart" }, panel);
      assert.equal(getInteractionSound(new ElementFixture("svg", {}, button)), null);
    }
  });

  it("ignores editable content while allowing a contenteditable=false subtree", () => {
    for (const value of ["", "true", "plaintext-only"]) {
      const editor = new ElementFixture("div", { contenteditable: value });
      assert.equal(getInteractionSound(new ElementFixture("button", {}, editor)), null);
      const staticContent = new ElementFixture("div", { contenteditable: "false" }, editor);
      assert.equal(getInteractionSound(new ElementFixture("button", {}, staticContent)), "tap");
    }
  });

  it("accepts only registered cue overrides on the activated control", () => {
    for (const cue of SOUND_CUES) {
      assert.equal(getInteractionSound(new ElementFixture("button", { "data-sound": cue })), cue);
    }
    assert.equal(getInteractionSound(new ElementFixture("button", { "data-sound": "invalid" })), "tap");
    const button = new ElementFixture("button");
    assert.equal(getInteractionSound(new ElementFixture("svg", { "data-sound": "heart" }, button)), "tap");
  });

  it("returns no sound when the DOM Element constructor is unavailable", () => {
    Reflect.deleteProperty(globalThis, "Element");
    try { assert.equal(getInteractionSound(new ElementFixture("button")), null); }
    finally { Object.defineProperty(globalThis, "Element", { configurable: true, value: ElementFixture }); }
  });
});
