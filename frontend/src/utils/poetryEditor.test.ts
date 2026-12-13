import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { serializePoem, type PoemContent } from "./poetry";

const fixtures: Record<string, string> = {
  "@/hooks/useAppStore": "export function useAppStore(){return globalThis.fixture.store}",
  "@/hooks/useCloudAccount": "export function useCloudAccount(){return globalThis.fixture.cloud}",
  "@/hooks/useNotificationTarget": "export const NOTIFICATION_RECORD_MISSING='missing';export const notificationTargetId=(category,id)=>category+id;export const useNotificationTarget=()=>false;",
  "@/components/molecules/BottomSheet": "import React from 'react';export function BottomSheet(p){globalThis.fixture.sheets.push(p);if(!p.open)return null;if(p.children?.type==='form')globalThis.fixture.form=p.children.props;return React.createElement('section',{'aria-label':p.title},p.children)}",
  "@/components/atoms/Button": "import React from 'react';export function Button(p){globalThis.fixture.buttons.push(p);return React.createElement('button',{type:p.type,disabled:p.disabled},p.children)}",
  "@/components/atoms/Input": "import React from 'react';export function Input(p){globalThis.fixture.inputs.push(p);return React.createElement(p.multiline?'textarea':'input',{'aria-label':p.label,value:p.value,readOnly:true})}",
  "@/components/atoms/Surface": "import React from 'react';export function Surface(p){return React.createElement('section',null,p.children)}",
  "@/components/atoms/Squircle": "import React from 'react';export function Squircle(p){return React.createElement(p.as||'span',null,p.children)}",
  "@/components/atoms/Icon": "export function Icon(){return null}",
};
const bundle = (await build({
  entryPoints: [fileURLToPath(new URL("../components/organisms/PoetryCorner/PoetryCorner.tsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
  external: ["react", "react/jsx-runtime", "react-dom"],
  alias: { "@": fileURLToPath(new URL("../", import.meta.url)), "@shared": fileURLToPath(new URL("../../../shared", import.meta.url)) },
  plugins: [{ name: "poetry-editor-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, args => fixtures[args.path] ? { path: args.path, namespace: "fixture" } : undefined);
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: fixtures[args.path] }));
  } }],
})).outputFiles[0].text;

const original = { title: "Penceremiz", body: "Aynı gökyüzüne\nİki pencere açtık.", poet: "Birlikte" };
function harness() {
  let cursor = 0, dirty = false;
  const slots: any[] = [];
  let effects: (() => void)[] = [];
  const updates: { id: string; input: PoemContent }[] = [], additions: string[] = [];
  const fixture = {
    buttons: [] as any[], inputs: [] as any[], sheets: [] as any[], rawButtons: [] as any[], form: null as any,
    acceptUpdate: true,
    cloud: { config: { url: "https://test.supabase.co" }, user: { id: "test-user-a" }, room: { id: "test-world-a" }, offlineWorld: null },
    store: {
      state: { partnerProfiles: { adil: { name: "Ada" }, sevgi: { name: "Deniz" } }, loveNotes: [
        { id: "existing-poem", text: serializePoem(original), author: "sevgi", createdAt: "2026-12-13T10:00:00.000Z", updatedAt: 1_000 },
      ] },
      activePartner: "adil", notificationDestination: null,
      addLoveNote(text: string) { additions.push(text); },
      updatePoem(id: string, input: PoemContent) {
        updates.push({ id, input: { title: input.title, body: input.body, poet: input.poet } });
        return fixture.acceptUpdate;
      },
      deleteLoveNote() {},
    },
  };
  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  const hooks = {
    useState(initial: any) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === "function" ? initial() : initial };
      return [slots[index].value, (value: any) => {
        const next = typeof value === "function" ? value(slots[index].value) : value;
        if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; }
      }];
    },
    useRef(initial: any) { const index = cursor++; slots[index] ??= { value: { current: initial } }; return slots[index].value; },
    useMemo(fn: () => unknown, deps: unknown[]) {
      const index = cursor++;
      if (!slots[index] || !same(slots[index].deps, deps)) slots[index] = { value: fn(), deps };
      return slots[index].value;
    },
    useEffect(fn: () => void | (() => void), deps: unknown[]) {
      const index = cursor++;
      if (slots[index] && same(slots[index].deps, deps)) return;
      const previous = slots[index]?.cleanup;
      slots[index] = { deps };
      effects.push(() => { previous?.(); slots[index].cleanup = fn(); });
    },
  };
  const actualRequire = createRequire(import.meta.url);
  const jsxRuntime = actualRequire("react/jsx-runtime");
  const captureJsx = (name: "jsx" | "jsxs") => (type: unknown, props: any, key: unknown) => {
    if (type === "button") fixture.rawButtons.push(props);
    return jsxRuntime[name](type, props, key);
  };
  const module = { exports: {} as { PoetryCorner: React.ComponentType } };
  vm.runInNewContext(bundle, {
    module, exports: module.exports, fixture,
    require: (name: string) => name === "react" ? { ...React, ...hooks }
      : name === "react/jsx-runtime" ? { ...jsxRuntime, jsx: captureJsx("jsx"), jsxs: captureJsx("jsxs") } : actualRequire(name),
  });
  function render() {
    let count = 0;
    do {
      assert.ok(++count < 20, "editor renders and effects must settle");
      dirty = false; cursor = 0; effects = [];
      fixture.buttons.length = fixture.inputs.length = fixture.sheets.length = fixture.rawButtons.length = 0;
      fixture.form = null;
      renderToStaticMarkup(React.createElement(module.exports.PoetryCorner));
      for (const effect of effects) effect();
    } while (dirty);
  }
  const composer = () => fixture.sheets.find(sheet => sheet.title !== "Şiir defterimiz");
  const notebook = () => fixture.sheets.find(sheet => sheet.title === "Şiir defterimiz");
  function edit() {
    fixture.rawButtons.find(button => button.className === "text-link").onClick(); render();
    assert.equal(notebook().open, true);
    fixture.buttons.find(button => button.children === "Şiiri düzenle").onClick(); render();
  }
  function change(input: PoemContent) {
    for (const [index, value] of [input.title, input.body, input.poet].entries()) fixture.inputs[index].onChange(value);
    render();
  }
  render();
  return { fixture, updates, additions, render, composer, notebook, edit, change,
    values: () => fixture.inputs.map(input => input.value),
    submit: () => { assert.ok(fixture.form); fixture.form.onSubmit({ preventDefault() {} }); render(); },
  };
}

describe("poetry notebook editing", () => {
  it("prefills all three fields and updates the existing poem before returning to its notebook", () => {
    const h = harness(); h.edit();
    assert.equal(h.composer().open, true);
    assert.equal(h.notebook().open, false);
    assert.deepEqual(h.values(), [original.title, original.body, original.poet]);
    const edited = { title: "Yeni başlık", body: "Yan yana dizelerimiz.", poet: "İkimiz" };
    h.change(edited); h.submit();
    assert.deepEqual(h.updates, [{ id: "existing-poem", input: edited }]);
    assert.deepEqual(h.additions, [], "editing must not create a second note");
    assert.equal(h.composer().open, false);
    assert.equal(h.notebook().open, true);
  });

  it("cancels back to the notebook and restores persisted values when reopened", () => {
    const h = harness(); h.edit();
    h.change({ title: "Kaydedilmeyen", body: "Taslak dize", poet: "Taslak şair" });
    h.composer().onClose(); h.render();
    assert.equal(h.composer().open, false);
    assert.equal(h.notebook().open, true);
    h.fixture.buttons.find(button => button.children === "Şiiri düzenle").onClick(); h.render();
    assert.deepEqual(h.values(), [original.title, original.body, original.poet]);
    assert.deepEqual(h.updates, []);
    assert.deepEqual(h.additions, []);
  });

  it("retains the edited draft and an actionable field error if the update is rejected", () => {
    const h = harness(); h.edit(); h.fixture.acceptUpdate = false;
    const draft = { title: "Denenecek", body: "Kaybolmayan bir taslak.", poet: "Biz" };
    h.change(draft); h.submit();
    assert.equal(h.composer().open, true);
    assert.equal(h.notebook().open, false);
    assert.deepEqual(h.values(), [draft.title, draft.body, draft.poet]);
    assert.match(h.fixture.inputs[1].error, /yeniden deneyebilirsin/);
    assert.deepEqual(h.updates, [{ id: "existing-poem", input: draft }]);
    assert.deepEqual(h.additions, []);
  });

  it("retires old edit callbacks when the project, account, world or selected partner changes", () => {
    const changes = [
      (h: ReturnType<typeof harness>) => { h.fixture.cloud.config.url = "https://other.supabase.co"; },
      (h: ReturnType<typeof harness>) => { h.fixture.cloud.user.id = "test-user-b"; },
      (h: ReturnType<typeof harness>) => { h.fixture.cloud.room.id = "test-world-b"; },
      (h: ReturnType<typeof harness>) => { h.fixture.store.activePartner = "sevgi"; },
    ];
    for (const changeScope of changes) {
      const h = harness(); h.edit();
      const oldSubmit = h.fixture.form.onSubmit, oldClose = h.composer().onClose;
      oldClose(); h.render();
      const oldOpen = h.fixture.buttons.find(button => button.children === "Şiiri düzenle").onClick;
      h.edit(); changeScope(h); h.render();
      assert.equal(h.composer().open, false);
      assert.equal(h.notebook().open, false);
      oldSubmit({ preventDefault() {} }); oldOpen(); h.render();
      assert.deepEqual(h.updates, []);
      assert.deepEqual(h.additions, []);
      assert.equal(h.composer().open, false, "an old entry callback cannot reopen the previous scope");
      h.edit();
      oldClose(); h.render();
      assert.equal(h.composer().open, true, "an old close callback cannot dismiss the current scope's draft");
    }
  });
});
