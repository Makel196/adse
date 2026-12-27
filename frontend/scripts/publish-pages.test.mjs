import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { after, test } from "node:test";
import { createReleaseTree, validatePagesOrigin } from "./publish-pages.mjs";

const tempParent = path.resolve(os.tmpdir());
const cwd = fs.mkdtempSync(path.join(tempParent, "adse-pages-test-"));
const dist = path.join(cwd, "release");
function git(args, encoding = "utf8") {
  const result = spawnSync("git", args, {
    cwd,
    encoding,
    shell: false,
    windowsHide: true,
  });
  assert.equal(result.status, 0, String(result.stderr));
  return result.stdout;
}
function put(name, data) {
  const target = path.join(dist, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}
git(["init", "-b", "main"]);
git(["config", "user.name", "ADSE fixture"]);
git(["config", "user.email", "adse-fixture@example.invalid"]);
fs.writeFileSync(path.join(cwd, "source.txt"), "source stays here\n");
git(["add", "--", "source.txt"]);
git(["commit", "-m", "fixture"]);
for (const name of [
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "version.json",
  "assets/app.js",
  "assets/app.css",
])
  put(name, `fixture ${name}\n`);
put("fonts/fixture.ttf", Buffer.from([0, 1, 2, 255, 128, 0]));
put("icons/icon.png", Buffer.from([137, 80, 78, 71, 0, 255]));
put("assets/app.js.map", "debug source map is not shipped");
put("kur.html", "<!doctype html><title>Android kurulumu</title>\n");
put("gizlilik.html", "<!doctype html><title>Gizlilik</title>\n");
put("legal.css", "body{margin:0}\n");
after(() => {
  const resolved = path.resolve(cwd);
  if (
    path.dirname(resolved) !== tempParent ||
    !path.basename(resolved).startsWith("adse-pages-test-")
  )
    throw new Error("Unsafe test cleanup path");
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3 });
});

test("only the intended GitHub repository is a publication target", () => {
  assert.equal(
    validatePagesOrigin("https://github.com/Makel196/adse.git"),
    "https://github.com/Makel196/adse",
  );
  assert.equal(
    validatePagesOrigin("git@github.com:Makel196/adse.git"),
    "https://github.com/Makel196/adse",
  );
  for (const value of [
    "https://github.com/Makel196/Kestrim.git",
    "https://github.com/other/adse.git",
    "https://token@github.com/Makel196/adse.git",
    "file:///somewhere",
  ])
    assert.throws(() => validatePagesOrigin(value));
});

test("release trees preserve binary bytes, add nojekyll and leave main/index/refs untouched", () => {
  const before = {
    head: git(["rev-parse", "HEAD"]),
    index: fs.readFileSync(path.join(cwd, ".git", "index")),
    refs: git(["for-each-ref", "--format=%(refname) %(objectname)"]),
    status: git(["status", "--porcelain"]),
  };
  const release = createReleaseTree({ cwd, dist });
  const listing = git(["ls-tree", "-r", "--name-only", release.tree]);
  assert.match(listing, /\.nojekyll/);
  assert.match(listing, /kur\.html/);
  assert.doesNotMatch(listing, /source\.txt|\.map/);
  assert.deepEqual(
    git(["show", `${release.tree}:fonts/fixture.ttf`], "buffer"),
    Buffer.from([0, 1, 2, 255, 128, 0]),
  );
  assert.equal(git(["rev-parse", "HEAD"]), before.head);
  assert.deepEqual(
    fs.readFileSync(path.join(cwd, ".git", "index")),
    before.index,
  );
  assert.equal(
    git(["for-each-ref", "--format=%(refname) %(objectname)"]),
    before.refs,
  );
  assert.equal(git(["status", "--porcelain"]), before.status);
  assert.equal(createReleaseTree({ cwd, dist }).tree, release.tree);
});

test("unexpected or secret files are rejected instead of copied into a static release", () => {
  put(".env.local", "not a public asset");
  assert.throws(() => createReleaseTree({ cwd, dist }), /Beklenmedik/);
  fs.unlinkSync(path.join(dist, ".env.local"));
  put("assets/app.js", "sb_secret_" + "x".repeat(40));
  assert.throws(() => createReleaseTree({ cwd, dist }), /Gizli anahtar/);
  put("assets/app.js", "fixture app.js\n");
  put("unknown.txt", "not allowed");
  assert.throws(() => createReleaseTree({ cwd, dist }), /Yayın dışı/);
  fs.unlinkSync(path.join(dist, "unknown.txt"));
});
