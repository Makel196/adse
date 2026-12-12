export interface CloudEpochTicket {
  generation: number;
  userId: string | null;
}
/** Monotonic ownership guard for async reads; token refresh for one owner keeps its epoch. */
export function createCloudEpoch() {
  let generation = 0;
  let userId: string | null = null;
  return {
    capture: (): CloudEpochTicket => ({ generation, userId }),
    invalidate: () => {
      generation += 1;
    },
    observe: (nextUser: string | null) => {
      if (nextUser === userId) return false;
      userId = nextUser;
      generation += 1;
      return true;
    },
    current: (ticket: CloudEpochTicket) =>
      ticket.generation === generation && ticket.userId === userId,
  };
}
export function newPresenceInstanceId(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues)
    globalThis.crypto.getRandomValues(bytes);
  else
    for (let i = 0; i < bytes.length; i += 1)
      bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type CloudAuthKind = "signin" | "signup" | "signout" | "device";
export function matchesCloudAuth(
  kind: CloudAuthKind,
  user: { id: string; email: string | null; isAnonymous?: boolean } | null,
  expectedEmail?: string,
): boolean {
  if (kind === "signout") return user === null;
  if (kind === "device") return !!user?.id && user.isAnonymous === true;
  return (
    !!user?.id &&
    !!expectedEmail &&
    user.email?.toLowerCase() === expectedEmail.toLowerCase()
  );
}
