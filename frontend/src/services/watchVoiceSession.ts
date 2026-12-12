import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import { createVoiceReplayGuard, parseVoiceSignal, shouldKeepOutgoingCall, stopVoiceStream, type VoiceSignal, type VoiceType } from "@/utils/watchVoice";

export type VoiceStatus = "idle" | "ringing" | "calling" | "connecting" | "connected" | "error";
export interface VoiceView { status: VoiceStatus; muted: boolean; error: string | null }
interface ActiveCall {
  id: string; peer: string; role: "caller" | "callee"; generation: number;
  stream: MediaStream | null; remote: MediaStream | null; pc: RTCPeerConnection | null;
  candidates: RTCIceCandidateInit[]; offerStarted: boolean;
}
interface VoiceDependencies {
  instanceId: string;
  peer: () => string | null;
  visible: () => boolean;
  getUserMedia: () => Promise<MediaStream>;
  createPeer: (configuration: RTCConfiguration) => RTCPeerConnection;
  send: (signal: VoiceSignal) => Promise<void>;
  onChange: (view: VoiceView) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  getIceServers?: () => Promise<RTCIceServer[]>;
  timeoutMs?: number;
}
export const DEFAULT_VOICE_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

/** One foreground, consented two-person call. Browser resources are injectable for checks. */
export class WatchVoiceSession {
  private active: ActiveCall | null = null;
  private generation = 0;
  private sequence = 0;
  private disposed = false;
  private replay = createVoiceReplayGuard();
  private ended = new Set<string>();
  private timeout: ReturnType<typeof setTimeout> | null = null;
  private ringing: ReturnType<typeof setInterval> | null = null;
  private disconnected: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> = Promise.resolve();
  private view: VoiceView = { status: "idle", muted: false, error: null };
  constructor(private readonly deps: VoiceDependencies) {}
  get state(): VoiceView { return this.view; }
  get hasActiveStream(): boolean { return !!this.active?.stream; }
  private emit(update: Partial<VoiceView>) {
    this.view = { ...this.view, ...update };
    if (!this.disposed) this.deps.onChange(this.view);
  }
  private current(call: ActiveCall) { return !this.disposed && this.active === call && call.generation === this.generation; }
  private async signal(type: VoiceType, call: Pick<ActiveCall, "id" | "peer">, extra: Partial<VoiceSignal> = {}) {
    const message: VoiceSignal = { v: 1, type, callId: call.id, from: this.deps.instanceId, to: call.peer, sequence: ++this.sequence, ...extra };
    const sending = this.sending.catch(() => {}).then(() => {
      const terminal = ["voice-end", "voice-decline", "voice-busy"].includes(type);
      if (!terminal && (this.disposed || this.active?.id !== call.id || this.active.peer !== call.peer)) return;
      return this.deps.send(message);
    });
    this.sending = sending;
    await sending;
  }
  private clearTimers() {
    if (this.timeout) clearTimeout(this.timeout);
    if (this.ringing) clearInterval(this.ringing);
    if (this.disconnected) clearTimeout(this.disconnected);
    this.timeout = this.ringing = this.disconnected = null;
  }
  private reset(status: VoiceStatus = "idle", error: string | null = null) {
    const call = this.active;
    this.active = null;
    if (call) {
      this.ended.add(`${call.peer}:${call.id}`);
      if (this.ended.size > 128) this.ended.delete(this.ended.values().next().value!);
    }
    this.generation++;
    this.clearTimers();
    if (call?.pc) {
      call.pc.onicecandidate = null;
      call.pc.ontrack = null;
      call.pc.onconnectionstatechange = null;
      call.pc.close();
    }
    stopVoiceStream(call?.stream);
    stopVoiceStream(call?.remote);
    this.deps.onRemoteStream(null);
    this.emit({ status, error, muted: false });
  }
  private fail(call: ActiveCall, cause: unknown) {
    if (!this.current(call)) return;
    void this.signal("voice-end", call).catch(() => {});
    const denied = cause instanceof Error && ["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(cause.name);
    const missing = cause instanceof Error && cause.name === "NotFoundError";
    const busy = cause instanceof Error && ["NotReadableError", "TrackStartError"].includes(cause.name);
    this.reset("error", denied ? "Sesli konuşma için mikrofon izni gerekiyor." : missing ? "Bu cihazda çalışan bir mikrofon bulunamadı." : busy ? "Mikrofon şu anda kullanılamıyor. Diğer görüşmeyi kapatıp yeniden deneyin." : cause instanceof Error && cause.name === "Error" && cause.message ? cause.message : "Sesli bağlantı kurulamadı. Yeniden deneyin.");
  }
  private armTimeout(call: ActiveCall) {
    if (this.timeout) clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.fail(call, new Error("Sesli bağlantı kurulamadı. Başka bir ağda yeniden deneyin.")), this.deps.timeoutMs ?? 25000);
  }
  private newCall(id: string, peer: string, role: ActiveCall["role"]): ActiveCall {
    const call: ActiveCall = { id, peer, role, generation: ++this.generation, stream: null, remote: null, pc: null, candidates: [], offerStarted: false };
    this.active = call;
    return call;
  }
  private async capture(call: ActiveCall): Promise<boolean> {
    const stream = await this.deps.getUserMedia();
    if (!this.current(call) || !this.deps.visible()) {
      stopVoiceStream(stream);
      if (this.current(call)) this.reset("idle", "Görüşmeye uygulama açıkken yeniden başlayabilirsiniz.");
      return false;
    }
    if (!stream.getAudioTracks().length) {
      stopVoiceStream(stream);
      throw new Error("Mikrofondan ses alınamadı. Yeniden deneyin.");
    }
    call.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.onended = () => this.fail(call, new Error("Mikrofon bağlantısı kesildi. Yeniden arayabilirsiniz."));
    }
    return true;
  }
  private async preparePeer(call: ActiveCall): Promise<RTCPeerConnection | null> {
    if (call.pc) return call.pc;
    const iceServers = this.deps.getIceServers ? await this.deps.getIceServers() : DEFAULT_VOICE_ICE_SERVERS;
    if (!this.current(call) || !call.stream || !this.deps.visible()) return null;
    const pc = this.deps.createPeer({ iceServers, bundlePolicy: "max-bundle" });
    call.pc = pc;
    for (const track of call.stream.getAudioTracks()) pc.addTrack(track, call.stream);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate && this.current(call)) void this.signal("voice-ice", call, { candidate: candidate.toJSON() }).catch(error => this.fail(call, error));
    };
    pc.ontrack = ({ streams, track }) => {
      if (!this.current(call)) return;
      if (track.kind !== "audio") { track.stop(); return; }
      call.remote = streams[0] ?? new MediaStream([track]);
      this.deps.onRemoteStream(call.remote);
    };
    pc.onconnectionstatechange = () => {
      if (!this.current(call)) return;
      if (pc.connectionState === "connected") {
        this.clearTimers();
        this.emit({ status: "connected", error: null });
      } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        this.fail(call, new Error("Sesli bağlantı kesildi. Yeniden arayabilirsiniz."));
      } else if (pc.connectionState === "disconnected" && !this.disconnected) {
        this.disconnected = setTimeout(() => this.fail(call, new Error("Sesli bağlantı kesildi. Yeniden arayabilirsiniz.")), 5000);
      }
    };
    return pc;
  }
  async call(): Promise<void> {
    if (this.disposed || this.active) return;
    const peer = this.deps.peer();
    if (!peer || peer === this.deps.instanceId || !this.deps.visible()) { this.emit({ status: "error", error: "Sevgilin de birlikte izleme odasına katılmalı." }); return; }
    const call = this.newCall(newPresenceInstanceId(), peer, "caller");
    this.emit({ status: "calling", muted: false, error: null });
    try {
      if (!await this.capture(call)) return;
      await this.signal("voice-invite", call);
      if (!this.current(call)) return;
      this.armTimeout(call);
      this.ringing = setInterval(() => {
        if (this.current(call) && this.view.status === "calling") void this.signal("voice-invite", call).catch(error => this.fail(call, error));
      }, 3000);
    } catch (error) { this.fail(call, error); }
  }
  async accept(): Promise<void> {
    const call = this.active;
    if (!call || call.role !== "callee" || this.view.status !== "ringing") return;
    this.clearTimers();
    this.emit({ status: "connecting", error: null });
    try {
      if (!await this.capture(call)) return;
      if (!await this.preparePeer(call)) return;
      await this.signal("voice-accept", call);
      if (this.current(call)) this.armTimeout(call);
    } catch (error) { this.fail(call, error); }
  }
  decline(): void {
    const call = this.active;
    if (call) void this.signal("voice-decline", call).catch(() => {});
    this.reset();
  }
  hangUp(): void {
    const call = this.active;
    if (call) void this.signal("voice-end", call).catch(() => {});
    this.reset();
  }
  toggleMute(): void {
    if (!this.active?.stream) return;
    const muted = !this.view.muted;
    for (const track of this.active.stream.getAudioTracks()) track.enabled = !muted;
    this.emit({ muted });
  }
  /** A permission dialog may hide the page before any track exists. */
  visibilityHidden(): void { if (this.hasActiveStream) this.hangUp(); }
  dispose(): void {
    if (this.disposed) return;
    const call = this.active;
    if (call) void this.signal("voice-end", call).catch(() => {});
    this.reset();
    this.disposed = true;
  }
  receive(payload: unknown): void {
    const message = parseVoiceSignal(payload);
    if (this.disposed || !message || message.to !== this.deps.instanceId || message.from === this.deps.instanceId || !this.replay(message)) return;
    const call = this.active;
    if (message.type === "voice-invite") {
      if (message.from !== this.deps.peer() || !this.deps.visible() || this.ended.has(`${message.from}:${message.callId}`)) return;
      if (call?.id === message.callId && call.peer === message.from) return;
      if (call) {
        if (call.role === "caller" && this.view.status === "calling" && !shouldKeepOutgoingCall(call.id, message.callId)) this.hangUp();
        else { void this.signal("voice-busy", { id: message.callId, peer: message.from }).catch(() => {}); return; }
      }
      const incoming = this.newCall(message.callId, message.from, "callee");
      this.emit({ status: "ringing", error: null, muted: false });
      this.armTimeout(incoming);
      return;
    }
    if (!call || message.callId !== call.id || message.from !== call.peer) return;
    if (["voice-end", "voice-decline", "voice-busy"].includes(message.type)) {
      const error = message.type === "voice-decline" ? "Arama reddedildi." : message.type === "voice-busy" ? "Diğer kişi şu an başka bir görüşmede." : null;
      this.reset("idle", error);
      return;
    }
    void this.negotiate(call, message).catch(error => this.fail(call, error));
  }
  private async flushCandidates(call: ActiveCall): Promise<void> {
    const pc = call.pc;
    if (!pc?.remoteDescription) return;
    const candidates = call.candidates.splice(0);
    for (const candidate of candidates) {
      if (!this.current(call)) return;
      await pc.addIceCandidate(candidate);
    }
  }
  private async negotiate(call: ActiveCall, message: VoiceSignal): Promise<void> {
    if (message.type === "voice-accept" && call.role === "caller" && !call.offerStarted) {
      call.offerStarted = true;
      this.clearTimers();
      this.emit({ status: "connecting" });
      this.armTimeout(call);
      const pc = await this.preparePeer(call);
      if (!pc || !this.current(call)) return;
      const offer = await pc.createOffer();
      if (!this.current(call)) return;
      await pc.setLocalDescription(offer);
      if (this.current(call)) await this.signal("voice-offer", call, { sdp: pc.localDescription?.sdp ?? offer.sdp });
    } else if (message.type === "voice-offer" && call.role === "callee" && this.view.status === "connecting" && call.pc && !call.pc.remoteDescription) {
      const pc = call.pc;
      await pc.setRemoteDescription({ type: "offer", sdp: message.sdp });
      if (!this.current(call)) return;
      await this.flushCandidates(call);
      const answer = await pc.createAnswer();
      if (!this.current(call)) return;
      await pc.setLocalDescription(answer);
      if (this.current(call)) await this.signal("voice-answer", call, { sdp: pc.localDescription?.sdp ?? answer.sdp });
    } else if (message.type === "voice-answer" && call.role === "caller" && call.pc && !call.pc.remoteDescription) {
      await call.pc.setRemoteDescription({ type: "answer", sdp: message.sdp });
      if (this.current(call)) await this.flushCandidates(call);
    } else if (message.type === "voice-ice" && message.candidate) {
      if (!call.pc?.remoteDescription) {
        if (call.candidates.length >= 64) throw new Error("Sesli bağlantı kurulamadı. Yeniden arayın.");
        call.candidates.push(message.candidate);
      } else await call.pc.addIceCandidate(message.candidate);
    }
  }
}
