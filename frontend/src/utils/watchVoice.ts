export const VOICE_TYPES = ["voice-invite", "voice-accept", "voice-offer", "voice-answer", "voice-ice", "voice-end", "voice-decline", "voice-busy"] as const;
export type VoiceType = (typeof VOICE_TYPES)[number];
interface VoiceBase { v: 1; type: VoiceType; callId: string; from: string; to: string; sequence: number }
export type VoiceSignal = VoiceBase & { sdp?: string; candidate?: RTCIceCandidateInit };
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const identifier = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value);

/** Signalling is deliberately audio-only and bounded; it never carries a media recording. */
export function parseVoiceSignal(value: unknown): VoiceSignal | null {
  if (!object(value) || value.v !== 1 || !VOICE_TYPES.includes(value.type as VoiceType) ||
      !identifier(value.callId) || !identifier(value.from) || !identifier(value.to) || value.from === value.to ||
      !Number.isSafeInteger(value.sequence) || (value.sequence as number) < 1) return null;
  const base: VoiceSignal = { v: 1, type: value.type as VoiceType, callId: value.callId, from: value.from, to: value.to, sequence: value.sequence as number };
  if (value.type === "voice-offer" || value.type === "voice-answer") {
    if (typeof value.sdp !== "string" || !value.sdp.startsWith("v=0") || value.sdp.length > 32768 ||
        value.sdp.match(/(?:^|\r?\n)m=audio\s/g)?.length !== 1 || /(?:^|\r?\n)m=(?!audio\s)\S+/.test(value.sdp)) return null;
    return { ...base, sdp: value.sdp };
  }
  if (value.type === "voice-ice") {
    const c = value.candidate;
    if (!object(c) || typeof c.candidate !== "string" || !c.candidate.startsWith("candidate:") || c.candidate.length > 4096 ||
        (c.sdpMid !== null && c.sdpMid !== undefined && (typeof c.sdpMid !== "string" || c.sdpMid.length > 64)) ||
        (c.sdpMLineIndex !== null && c.sdpMLineIndex !== undefined && c.sdpMLineIndex !== 0) ||
        (c.usernameFragment !== null && c.usernameFragment !== undefined && (typeof c.usernameFragment !== "string" || c.usernameFragment.length > 256))) return null;
    return { ...base, candidate: { candidate: c.candidate, sdpMid: c.sdpMid as string | null | undefined, sdpMLineIndex: c.sdpMLineIndex as number | null | undefined, usernameFragment: c.usernameFragment as string | null | undefined } };
  }
  return base;
}

export function shouldKeepOutgoingCall(outgoingId: string, incomingId: string): boolean {
  return outgoingId < incomingId;
}

/** A small replay window is scoped to a peer and call, never to an account claim. */
export function createVoiceReplayGuard() {
  const seen = new Map<string, number>();
  return (signal: VoiceSignal): boolean => {
    const key = `${signal.from}:${signal.callId}`;
    if (signal.sequence <= (seen.get(key) ?? 0)) return false;
    seen.set(key, signal.sequence);
    if (seen.size > 128) seen.delete(seen.keys().next().value!);
    return true;
  };
}

export function stopVoiceStream(stream: MediaStream | null | undefined): void {
  for (const track of stream?.getTracks() ?? []) {
    track.onended = null;
    track.stop();
  }
}
