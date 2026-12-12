import assert from "node:assert/strict";
import test from "node:test";
import { mayBootApp } from "./appFrame";

function frame(url: string, parentUrl?: string) {
  const self = {} as Window;
  return {
    self,
    top: parentUrl ? {} as Window : self,
    location: new URL(url) as unknown as Location,
    parent: { location: new URL(parentUrl ?? url) } as unknown as Window,
  };
}

test("the published app starts top-level and refuses third-party and same-origin frames", () => {
  const url = "https://makel196.github.io/adse/";
  assert.equal(mayBootApp(frame(url)), true);
  assert.equal(mayBootApp(frame(url, "https://www.hdfilmcehennemi.nl/film/")), false);
  assert.equal(mayBootApp(frame(url, url)), false);
});

test("the desktop phone preview only allows a same-origin loopback parent", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.equal(mayBootApp(frame(`http://${host}:3322/`, `http://${host}:3322/preview`)), true);
    assert.equal(mayBootApp(frame(`http://${host}:3322/`, `http://${host}:3323/preview`)), false);
  }
  assert.equal(mayBootApp(frame("https://localhost.example/", "https://localhost.example/")), false);
});

test("an inaccessible cross-origin preview parent fails closed", () => {
  const context = frame("http://localhost:3322/", "https://example.com/");
  Object.defineProperty(context.parent, "location", { get() { throw new Error("Cross-origin access"); } });
  assert.equal(mayBootApp(context), false);
});
