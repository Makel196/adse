export interface NotePart {
  text: string;
  href?: string;
}

/** Keep notes as text; only explicit secure web addresses become links. */
export function splitNoteLinks(text: string): NotePart[] {
  const parts: NotePart[] = [];
  const addresses = /(?:https:\/\/|www\.)[^\s<>"“”‘’]+/giu;
  let cursor = 0;
  for (const match of text.matchAll(addresses)) {
    const start = match.index!;
    // Don't turn pieces of an email, another scheme or a word into links.
    if (start > 0 && /[\p{L}\p{N}_@/.-]/u.test(text[start - 1])) continue;
    let address = match[0];
    const counts: Record<string, number> = {};
    for (const character of address) counts[character] = (counts[character] ?? 0) + 1;
    const opening: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    let end = address.length;
    while (end > 0) {
      const last = address[end - 1];
      if (/[.,!?;:…']/u.test(last) || (opening[last] && counts[last] > (counts[opening[last]] ?? 0))) {
        counts[last]--;
        end--;
      } else break;
    }
    address = address.slice(0, end);
    let url: URL;
    try {
      url = new URL(/^www\./i.test(address) ? `https://${address}` : address);
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password) continue;
    } catch { continue; }
    if (start > cursor) parts.push({ text: text.slice(cursor, start) });
    parts.push({ text: address, href: url.href });
    cursor = start + address.length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts.length ? parts : [{ text }];
}
