import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const publicDir = path.join(rootDir, "public");
const androidRelease = validateAndroidRelease(JSON.parse(
  fs.readFileSync(path.join(rootDir, "android-release.json"), "utf8"),
));

/** Keep APK integrity metadata tied to one immutable ADSE release. */
export function validateAndroidRelease(value) {
  const failure = () => { throw new Error("Android yayın bilgisi geçersiz; sürüm, dosya boyutu, SHA-256 ve sabit sürüm bağlantısını kontrol edin."); };
  if (!value || typeof value !== "object" || Array.isArray(value)) return failure();
  const allowed = new Set(["runtimeVersion", "version", "versionCode", "sha256", "size", "url"]);
  if (Object.keys(value).some((key) => !allowed.has(key)) ||
    typeof value.runtimeVersion !== "string" || !/^\d+(?:\.\d+)+$/.test(value.runtimeVersion) || value.runtimeVersion.length > 32 ||
    typeof value.version !== "string" || !/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(value.version) || value.version.length > 32 ||
    value.version !== value.runtimeVersion && !value.version.startsWith(value.runtimeVersion + ".") ||
    !Number.isSafeInteger(value.versionCode) || value.versionCode < 1 || value.versionCode > 2100000000) return failure();
  const parts = value.runtimeVersion.split(".").map(Number);
  const requiresIntegrity = parts[0] > 2 || parts[0] === 2 && parts[1] >= 6;
  const hasIntegrity = ["sha256", "size", "url"].some((key) => value[key] !== undefined);
  if (requiresIntegrity || hasIntegrity) {
    if (typeof value.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value.sha256) ||
      !Number.isSafeInteger(value.size) || value.size < 1 || value.size > 80 * 1024 * 1024 ||
      value.url !== `https://github.com/Makel196/adse/releases/download/v${value.version}/ADSE.apk`) return failure();
  }
  return {
    runtimeVersion: value.runtimeVersion, version: value.version, versionCode: value.versionCode,
    ...(hasIntegrity ? { sha256: value.sha256, size: value.size, url: value.url } : {}),
  };
}

const PUBLIC_CLOUD_ENV = ["ADSE_SUPABASE_URL", "ADSE_SUPABASE_PUBLISHABLE_KEY"];

/** Only the two intentionally public settings may enter the browser bundle. */
export function readPublicCloudConfig({
  env = process.env,
  envFile = path.join(rootDir, ".env.local"),
  required = env.ADSE_REQUIRE_CLOUD === "true",
} = {}) {
  const local = {};
  if (fs.existsSync(envFile)) {
    const source = fs.readFileSync(envFile, "utf8").replace(/^\uFEFF/, "");
    for (const line of source.split(/\r?\n/)) {
      const match = line.match(
        /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/,
      );
      if (!match || !PUBLIC_CLOUD_ENV.includes(match[1])) continue;
      let value = match[2];
      if (value.startsWith('"') || value.startsWith("'")) {
        const quote = value[0];
        const end = value.indexOf(quote, 1);
        if (end < 0 || !/^\s*(?:#.*)?$/.test(value.slice(end + 1))) {
          throw new Error(`${match[1]} için .env.local satırı okunamadı.`);
        }
        value = value.slice(1, end);
      } else {
        value = value.replace(/\s+#.*$/, "").trim();
      }
      local[match[1]] = value;
    }
  }
  const url = String(
    env.ADSE_SUPABASE_URL ?? local.ADSE_SUPABASE_URL ?? "",
  ).trim();
  const publishableKey = String(
    env.ADSE_SUPABASE_PUBLISHABLE_KEY ??
      local.ADSE_SUPABASE_PUBLISHABLE_KEY ??
      "",
  ).trim();
  if (!url && !publishableKey && !required)
    return { url: "", publishableKey: "" };
  if (!url || !publishableKey) {
    throw new Error(
      "Ortak kullanım için ADSE_SUPABASE_URL ve ADSE_SUPABASE_PUBLISHABLE_KEY birlikte ayarlanmalıdır.",
    );
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "ADSE_SUPABASE_URL geçerli bir HTTPS proje adresi olmalıdır.",
    );
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !["", "/"].includes(parsed.pathname)
  ) {
    throw new Error(
      "ADSE_SUPABASE_URL yalnızca HTTPS proje adresi olmalıdır; kullanıcı bilgisi veya ek yol içeremez.",
    );
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(publishableKey)) {
    throw new Error(
      "ADSE_SUPABASE_PUBLISHABLE_KEY için sb_publishable_ anahtarı kullanın; gizli veya service_role anahtarı kabul edilmez.",
    );
  }
  return { url: parsed.origin, publishableKey };
}

/** Google Play needs a named operator and a working contact on these pages. */
export function readLegal(file = path.join(rootDir, "legal.json")) {
  const { operator = "", contactEmail = "" } = JSON.parse(fs.readFileSync(file, "utf8"));
  if (typeof operator !== "string" || operator.length > 120 || /[\p{Cc}]/u.test(operator) ||
    typeof contactEmail !== "string" || contactEmail && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(contactEmail)) {
    throw new Error("legal.json içindeki yayıncı adını ve iletişim adresini kontrol edin.");
  }
  return { operator: operator.trim(), contactEmail };
}

export function renderLegalPage(html, cloud, { operator, contactEmail }) {
  const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const mail = `<a href="mailto:${contactEmail}">${contactEmail}</a>`;
  const values = {
    "<!--ADSE_OPERATOR-->": operator ? `<p>Hizmeti işleten: <strong>${escape(operator)}</strong></p>` : "",
    "<!--ADSE_CONTACT-->": contactEmail ? `<h2>İletişim</h2><p>Soruların ve taleplerin için: ${mail}</p>` : "",
    "<!--ADSE_LOST_KEY-->": contactEmail ? `<h2>Anahtarın da yoksa</h2><p>${mail} adresine yaz. Hesabın sana ait olduğunu doğrulamak için dünyandaki isimleri ve yaklaşık oluşturma tarihini belirt.</p>` : "",
    "__ADSE_SUPABASE_URL__": cloud.url,
    "__ADSE_SUPABASE_PUBLISHABLE_KEY__": cloud.publishableKey,
  };
  return Object.entries(values).reduce((text, [mark, value]) => text.replaceAll(mark, () => value), html);
}

export function writeLegalPages(targetDir) {
  const cloud = readPublicCloudConfig(), legal = readLegal();
  if (!legal.operator || !legal.contactEmail)
    console.warn("Uyarı: frontend/legal.json içinde yayıncı adı veya iletişim adresi boş. Google Play başvurusundan önce doldurun.");
  for (const name of ["gizlilik.html", "sartlar.html", "hesap-sil.html"]) {
    const file = path.join(targetDir, name);
    fs.writeFileSync(file, renderLegalPage(fs.readFileSync(file, "utf8"), cloud, legal), "utf8");
  }
}

function readAppMeta() {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(rootDir, "package.json"), "utf8"),
  );
  const version = pkg.version ?? "1.1.0";
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const revision = /^[a-f0-9]{7,40}$/i.test(process.env.GITHUB_SHA ?? "")
    ? process.env.GITHUB_SHA.slice(0, 8)
    : "";
  return {
    version,
    buildId: [
      version,
      `${stamp}${String(now.getUTCMilliseconds()).padStart(3, "0")}`,
      revision,
    ]
      .filter(Boolean)
      .join("-"),
    builtAt: now.toISOString(),
  };
}

export function prepareDist(meta = readAppMeta(), outputDir = distDir) {
  const targetDir = path.resolve(outputDir);
  const previewDir = path.join(
    rootDir,
    "node_modules",
    ".cache",
    "adse-preview",
    "dist",
  );
  if (targetDir !== distDir && targetDir !== previewDir) {
    throw new Error("Derleme klasörü ADSE çalışma alanında olmalıdır.");
  }
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(targetDir, "assets"), { recursive: true });

  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, targetDir, { recursive: true });
  }

  writeLegalPages(targetDir);

  const swPath = path.join(targetDir, "sw.js");
  if (fs.existsSync(swPath)) {
    const swRaw = fs.readFileSync(swPath, "utf8");
    fs.writeFileSync(
      swPath,
      swRaw
        .replace(/__ADSE_CACHE_VERSION__/g, `adse-cache-${meta.buildId}`)
        .replace(/__ADSE_BUILD_ID__/g, meta.buildId),
      "utf8",
    );
  }

  fs.writeFileSync(
    path.join(targetDir, "version.json"),
    JSON.stringify(
      {
        version: meta.version,
        buildId: meta.buildId,
        builtAt: meta.builtAt,
        android: androidRelease,
        notes:
          "Notlara ve şiirlere ifade bırakabilir, birikimi TL, dolar, euro ve altınla tutabilirsin. Adımlar iki kez sayılmaz; telefon yanında değilken elle eklenir. Filmler düzenlenebilir. Güvenlik ve gizlilik bölümü eklendi. İki telefona da Android 2.19.0 paketini kurun.",
      },
      null,
      2,
    ),
    "utf8",
  );

  writeAppHtml(meta, targetDir);
  return meta;
}

export function writeAppHtml(meta, outputDir = distDir) {
  const rawHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  const builtHtml = rawHtml
    .replace(
      '<script type="module" src="/src/main.tsx"></script>',
      `<link rel="stylesheet" href="./assets/app.css?v=${meta.buildId}" />\n    <script type="module" src="./assets/app.js?v=${meta.buildId}"></script>`,
    )
    .replace("./sw.js", `./sw.js?v=${meta.buildId}`);
  fs.writeFileSync(path.join(outputDir, "index.html"), builtHtml, "utf8");
}

export function createBuildOptions(
  minify = true,
  meta = readAppMeta(),
  outputDir = distDir,
) {
  const cloud = readPublicCloudConfig();
  return {
    entryPoints: [path.join(rootDir, "src/main.tsx")],
    bundle: true,
    minify,
    sourcemap: !minify,
    format: "esm",
    target: ["es2020", "safari15"],
    jsx: "automatic",
    outfile: path.join(outputDir, "assets/app.js"),
    alias: {
      "@": path.join(rootDir, "src"),
      "@shared": path.resolve(rootDir, "../shared"),
    },
    external: ["../fonts/*", "./fonts/*", "./icons/*"],
    define: {
      "process.env.NODE_ENV": JSON.stringify(
        minify ? "production" : "development",
      ),
      __ADSE_APP_VERSION__: JSON.stringify(meta.version),
      __ADSE_BUILD_ID__: JSON.stringify(meta.buildId),
      __ADSE_SUPABASE_URL__: JSON.stringify(cloud.url),
      __ADSE_SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(cloud.publishableKey),
    },
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const meta = prepareDist();
  await esbuild.build(createBuildOptions(true, meta));
  console.log(`Build tamamlandi: dist/ (sürüm ${meta.buildId})`);
}
