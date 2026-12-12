export const POEM_MARKER = "[şiir]\n";
export const MAX_POEM_LENGTH = 1500;

export interface PoemContent {
  title: string;
  body: string;
  poet: string;
}

export function isPoemText(text: unknown): text is string {
  return typeof text === "string" && text.startsWith(POEM_MARKER);
}

function normalizePoem(input: PoemContent): PoemContent {
  if (typeof input.body !== "string" || !input.body.trim()) {
    throw new Error("Önce kalbinden birkaç dize yaz.");
  }
  const body = input.body.replace(/\r\n?/g, "\n").trim();
  const title = input.title.trim();
  const poet = input.poet.trim();
  if (body.length > MAX_POEM_LENGTH) {
    throw new Error("Şiirin en fazla 1500 karakter olabilir.");
  }
  if (title.length > 80 || poet.length > 80) {
    throw new Error("Başlık ve şair adı en fazla 80 karakter olabilir.");
  }
  return { title, body, poet };
}

/** Poems travel through the existing private notes sync without a schema change. */
export function serializePoem(input: PoemContent): string {
  return POEM_MARKER + JSON.stringify({ version: 1, ...normalizePoem(input) });
}

export function parsePoem(text: unknown): PoemContent | null {
  if (!isPoemText(text)) return null;
  try {
    const parsed: unknown = JSON.parse(text.slice(POEM_MARKER.length));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    const value = parsed as Record<string, unknown>;
    if (
      value.version !== 1 ||
      typeof value.title !== "string" ||
      typeof value.body !== "string" ||
      typeof value.poet !== "string"
    )
      return null;
    return normalizePoem({
      title: value.title,
      body: value.body,
      poet: value.poet,
    });
  } catch {
    return null;
  }
}
