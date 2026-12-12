/** The authenticated app runs top-level; the desktop preview is local only. */
export function mayBootApp(frame: Pick<Window, "self" | "top" | "parent" | "location">): boolean {
  if (frame.top === frame.self) return true;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(frame.location.hostname)) return false;
  try {
    return frame.parent.location.origin === frame.location.origin;
  } catch {
    return false;
  }
}
