import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readPublicCloudConfig } from "./build.mjs";

const frontendDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const projectDir = path.dirname(frontendDir);
export const PAGES_BRANCH = "codex/pages";
const PAGES_REF = `refs/heads/${PAGES_BRANCH}`;
const OBJECT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const ROOT_FILES = new Set([
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "version.json",
]);
const ROOT_DIRS = new Set(["assets", "fonts", "icons"]);
const EXTRA_ROOT_FILES = new Set([
  "kur.html",
  "gizlilik.html",
  "sartlar.html",
  "hesap-sil.html",
  "legal.css",
]);
const SECRET =
  /(?:sb_secret_[A-Za-z0-9_-]{16,}|sbp_[A-Za-z0-9]{25,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;

function git(args, cwd, { input, accepted = [0] } = {}) {
  const result = spawnSync("git", args, {
    cwd,
    input,
    encoding: "buffer",
    shell: false,
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error)
    throw new Error(`Git ${args[0]} başlatılamadı: ${result.error.message}`);
  if (!accepted.includes(result.status))
    throw new Error(
      `Git ${args[0]} başarısız: ${result.stderr.toString("utf8").trim() || `çıkış ${result.status}`}`,
    );
  return { status: result.status, text: result.stdout.toString("utf8").trim() };
}
function objectId(value) {
  if (!OBJECT_ID.test(value))
    throw new Error("Git geçerli bir nesne kimliği döndürmedi.");
  return value;
}
export function validatePagesOrigin(origin) {
  const match = origin.match(
    /^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/,
  );
  if (
    !match ||
    match[1].toLowerCase() !== "makel196" ||
    match[2].toLowerCase() !== "adse"
  ) {
    throw new Error(
      "Statik yayın yalnızca github.com/Makel196/adse origin deposuna gönderilebilir.",
    );
  }
  return "https://github.com/Makel196/adse";
}
function allowedFile(relative) {
  if (ROOT_FILES.has(relative) || EXTRA_ROOT_FILES.has(relative)) return true;
  if (
    /^assets\/[A-Za-z0-9_.\/-]+\.(?:js|css|png|svg|webp|woff2?|ttf)$/.test(
      relative,
    )
  )
    return true;
  if (/^fonts\/[A-Za-z0-9_.\/-]+\.(?:ttf|woff2?|otf)$/.test(relative))
    return true;
  return /^icons\/[A-Za-z0-9_.\/-]+\.(?:png|svg|webp|ico)$/.test(relative);
}

/** Snapshot only static release files; paths and Git blobs never pass through a shell. */
export function createReleaseTree({
  cwd = projectDir,
  dist = path.join(frontendDir, "dist"),
} = {}) {
  const files = new Map();
  const snapshot = (directory, prefix = "") => {
    for (const item of fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.isSymbolicLink())
        throw new Error(`Sembolik bağlantı yayımlanmaz: ${relative}`);
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(item.name))
        throw new Error(`Beklenmedik yayın dosyası: ${relative}`);
      if (item.isDirectory()) {
        if (
          (!prefix && !ROOT_DIRS.has(item.name)) ||
          ["node_modules", "dist", "artifacts", "cache"].includes(item.name)
        )
          throw new Error(`Yayın dışı klasör: ${relative}`);
        snapshot(path.join(directory, item.name), relative);
      } else if (item.isFile()) {
        if (relative.endsWith(".map")) continue;
        if (!allowedFile(relative))
          throw new Error(`Yayın dışı dosya: ${relative}`);
        const bytes = fs.readFileSync(path.join(directory, item.name));
        if (
          /\.(?:js|css|html|json|webmanifest|svg)$/.test(relative) &&
          SECRET.test(bytes.toString("utf8"))
        )
          throw new Error(
            `Gizli anahtar olabilecek içerik: ${relative}. Gönderim yapılmadı.`,
          );
        files.set(relative, bytes);
      } else throw new Error(`Yayın dışı dosya türü: ${relative}`);
    }
  };
  snapshot(dist);
  for (const name of [...ROOT_FILES, "assets/app.js", "assets/app.css"]) {
    if (!files.has(name))
      throw new Error(`Derleme eksik: ${name}. Önce npm run build çalıştırın.`);
  }
  files.set(".nojekyll", Buffer.alloc(0));
  const tree = { entries: new Map() };
  for (const [relative, bytes] of files) {
    const parts = relative.split("/");
    let node = tree;
    for (const name of parts.slice(0, -1)) {
      if (!node.entries.has(name))
        node.entries.set(name, { entries: new Map() });
      node = node.entries.get(name);
    }
    node.entries.set(parts.at(-1), { bytes });
  }
  const write = (node) => {
    const entries = [];
    for (const [name, entry] of [...node.entries].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const isTree = !!entry.entries;
      const hash = isTree
        ? write(entry)
        : objectId(
            git(["hash-object", "-w", "--stdin"], cwd, { input: entry.bytes })
              .text,
          );
      entries.push(
        Buffer.from(
          `${isTree ? "040000 tree" : "100644 blob"} ${hash}\t${name}\0`,
          "utf8",
        ),
      );
    }
    return objectId(
      git(["mktree", "-z"], cwd, { input: Buffer.concat(entries) }).text,
    );
  };
  return { tree: write(tree), files, fileCount: files.size };
}

function verifyRelease(files) {
  const meta = JSON.parse(files.get("version.json").toString("utf8"));
  const pkg = JSON.parse(
    fs.readFileSync(path.join(frontendDir, "package.json"), "utf8"),
  );
  if (
    meta.version !== pkg.version ||
    typeof meta.buildId !== "string" ||
    !meta.buildId.startsWith(`${pkg.version}-`) ||
    !/^[A-Za-z0-9.-]+$/.test(meta.buildId) ||
    !Number.isFinite(Date.parse(meta.builtAt))
  )
    throw new Error(
      "Yayın sürüm bilgisi eksik/eski. Önce npm run build çalıştırın.",
    );
  const html = files.get("index.html").toString("utf8");
  if (
    !html.includes(`app.js?v=${meta.buildId}`) ||
    !html.includes(`app.css?v=${meta.buildId}`)
  )
    throw new Error("HTML ve derleme sürümü eşleşmiyor. Yeniden derleyin.");
  const cloud = readPublicCloudConfig({ required: true });
  const bundle = files.get("assets/app.js").toString("utf8");
  if (!bundle.includes(cloud.url) || !bundle.includes(cloud.publishableKey))
    throw new Error(
      "Derlenmiş uygulama güncel public Supabase bağlantısını içermiyor. Yeniden derleyin.",
    );
  return meta;
}

export function publishPages({ dryRun = false } = {}) {
  const origin = git(["remote", "get-url", "origin"], projectDir).text;
  const repository = validatePagesOrigin(origin);
  const top = git(["rev-parse", "--show-toplevel"], projectDir).text;
  if (path.resolve(top).toLowerCase() !== projectDir.toLowerCase())
    throw new Error("Yayın ADSE çalışma alanından çalıştırılmalıdır.");
  const release = createReleaseTree();
  const meta = verifyRelease(release.files);
  if (dryRun) {
    console.log(
      `Yayın doğrulandı: ${meta.buildId}, ${release.fileCount} dosya, tree ${release.tree}. Ref, index veya uzak depo değiştirilmedi.`,
    );
    return {
      tree: release.tree,
      fileCount: release.fileCount,
      buildId: meta.buildId,
      published: false,
    };
  }
  const remote = git(
    ["ls-remote", "--exit-code", "--heads", "origin", PAGES_REF],
    projectDir,
    { accepted: [0, 2] },
  );
  let parent;
  if (remote.status === 0) {
    parent = objectId(remote.text.split(/\s+/)[0]);
    git(
      ["fetch", "--no-tags", "--no-write-fetch-head", "origin", PAGES_REF],
      projectDir,
    );
    git(["cat-file", "-e", `${parent}^{commit}`], projectDir);
  }
  if (
    parent &&
    git(["rev-parse", `${parent}^{tree}`], projectDir).text === release.tree
  ) {
    console.log(
      "Aynı statik yayın zaten codex/pages dalında; yeni commit veya push gerekmedi.",
    );
    return {
      tree: release.tree,
      commit: parent,
      fileCount: release.fileCount,
      buildId: meta.buildId,
      published: true,
    };
  }
  const source = objectId(git(["rev-parse", "HEAD"], projectDir).text);
  const args = ["commit-tree", release.tree, ...(parent ? ["-p", parent] : [])];
  const commit = objectId(
    git(args, projectDir, {
      input: Buffer.from(
        `ADSE ${meta.version} - ${meta.buildId}\n\nSource: ${source}\n`,
        "utf8",
      ),
    }).text,
  );
  git(["push", "--porcelain", "origin", `${commit}:${PAGES_REF}`], projectDir);
  console.log(
    `Statik yayın gönderildi: ${repository}/tree/${PAGES_BRANCH}\nPages dağıtımı tamamlanınca telefonlar yeni sürümü algılar.`,
  );
  return {
    tree: release.tree,
    commit,
    fileCount: release.fileCount,
    buildId: meta.buildId,
    published: true,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  if (args.some((arg) => !["--dry-run", "--help"].includes(arg))) {
    console.error(
      "Kullanım: node frontend/scripts/publish-pages.mjs [--dry-run]",
    );
    process.exitCode = 1;
  } else if (args.includes("--help")) {
    console.log(
      "Hazır üretim derlemesini codex/pages dalına gönderir; çalışma dalı ve index değişmez. --dry-run yalnızca doğrular ve yerel Git nesneleri oluşturur.",
    );
  } else {
    try {
      publishPages({ dryRun: args.includes("--dry-run") });
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
