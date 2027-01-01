import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import { DEFAULT_VOICE_ICE_SERVERS, createVoiceReplayGuard, parseVoiceSignal, shouldKeepOutgoingCall, stopVoiceStream, type VoiceSignal, type VoiceType } from "@/utils/watchVoice";

export type VoiceStatus = "idle" | "ringing" | "calling" | "connecting" | "connected" | "error";
export interface VoiceView { status: VoiceStatus; muted: boolean; error: string | null }
interface ActiveCall {
  id: string; peer: string; role: "caller" | "callee"; generation: number;
  stream: MediaStream | null; remote: MediaStream | null; pc: RTCPeerConnection | null;
  candidates: RTCIceCandidateInit[]; offerStarted: boolean; receivedDescription: boolean; hasRelay: boolean;
  established: boolean; recovering: boolean;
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
  retryMs?: number;
  recoveryMs?: number;
  restartMs?: number;
}
const DROPPED = "Sesli bağlantı kesildi. Yeniden arayabilirsin.";
const TRANSIENT = ["WATCH_NOT_READY", "WATCH_DISCONNECTED", "WATCH_SEND_UNCONFIRMED", "WATCH_SEND_FAILED"];
const iceIdentity = (sdp: string | undefined) => sdp?.match(/^a=ice-ufrag:(\S+)/m)?.[1] ?? null;
const MIC_BUSY = "Mikrofon kullanılamıyor. WhatsApp veya başka bir görüşme açıksa kapatıp yeniden dene.";

/** One foreground, consented two-person call. Browser resources are injectable for checks. */
export class WatchVoiceSession {
  private active: ActiveCall | null = null;
  private generation = 0;
  private sequence = 0;
  private disposed = false;
  private replay = createVoiceReplayGuard();
  private ended = new Set<string>();
  private timeout: ReturnType<typeof setTimeout> | null = null;
  private retry: ReturnType<typeof setInterval> | null = null;
  private disconnected: ReturnType<typeof setTimeout> | null = null;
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
    const terminal = ["voice-end", "voice-decline", "voice-busy"].includes(type);
    if (!terminal && (this.disposed || this.active?.id !== call.id || this.active.peer !== call.peer)) return;
    // Sending on the joined socket already preserves order. Waiting for each
    // broadcast ack before sending the next ICE candidate can cost many seconds.
    try { await this.deps.send(message); }
    catch (error) {
      // The room socket can drop for a moment on mobile networks, or miss an
      // acknowledgement. Timers retry the handshake and still bound the call.
      if (!TRANSIENT.includes(String((error as { code?: unknown } | null)?.code))) throw error;
    }
  }
  private clearTimers() {
    if (this.timeout) clearTimeout(this.timeout);
    if (this.retry) clearInterval(this.retry);
    if (this.disconnected) clearTimeout(this.disconnected);
    this.timeout = this.retry = this.disconnected = null;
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
    const busy = cause instanceof Error && ["NotReadableError", "TrackStartError", "AbortError"].includes(cause.name);
    const message = denied ? "Mikrofon izni gerekli. Uygulama izinlerinde ADSE için mikrofonu açıp yeniden dene."
      : missing ? "Bu cihazda çalışan bir mikrofon bulunamadı."
      : busy ? MIC_BUSY
      : cause instanceof Error && cause.name === "Error" && cause.message ? cause.message
      : "Sesli bağlantı kurulamadı. Yeniden deneyin.";
    this.reset("error", message);
  }
  private connectionError(call: ActiveCall) {
    if (this.view.status === "calling" || this.view.status === "ringing") return new Error("Arama yanıtlanmadı. Yeniden arayabilirsin.");
    if (call.established) return new Error(DROPPED);
    if (call.pc && !call.hasRelay && this.view.status === "connecting")
      return new Error("Doğrudan ses bağlantısı kurulamadı. Ses aktarıcısı devrede değil. Farklı bir ağda yeniden deneyin.");
    return new Error(DROPPED);
  }
  private armTimeout(call: ActiveCall) {
    if (this.timeout) clearTimeout(this.timeout);
    this.timeout = setTimeout(() => this.fail(call, this.connectionError(call)), this.deps.timeoutMs ?? 30000);
  }
  private retryHandshake(call: ActiveCall) {
    if (this.retry) clearInterval(this.retry);
    this.retry = setInterval(() => {
      if (!this.current(call) || !this.deps.visible()) return;
      let attempt: Promise<void> | undefined;
      if (this.view.status === "calling") attempt = this.signal("voice-invite", call);
      if (this.view.status === "connecting" && call.pc) {
        const local = call.pc.localDescription;
        // localDescription now includes any candidates gathered since the first send.
        if (local?.type === "offer" && !call.receivedDescription) attempt = this.signal("voice-offer", call, { sdp: local.sdp });
        else if (local?.type === "answer" && !call.established) attempt = this.signal("voice-answer", call, { sdp: local.sdp });
        else if (call.role === "callee" && !call.receivedDescription) attempt = this.signal("voice-accept", call);
      }
      void attempt?.catch(error => this.fail(call, error));
    }, this.deps.retryMs ?? 3000);
  }
  private newCall(id: string, peer: string, role: ActiveCall["role"]): ActiveCall {
    const call: ActiveCall = { id, peer, role, generation: ++this.generation, stream: null, remote: null, pc: null, candidates: [], offerStarted: false, receivedDescription: false, hasRelay: false, established: false, recovering: false };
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
    if (!stream.getAudioTracks().length || stream.getAudioTracks().some(track => track.readyState === "ended")) {
      stopVoiceStream(stream);
      throw new Error("Mikrofondan ses alınamadı. Yeniden deneyin.");
    }
    call.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.onended = () => this.fail(call, new Error("Mikrofon bağlantısı kesildi. Yeniden arayabilirsiniz."));
      track.onmute = track.onunmute = () => {
        if (this.current(call)) this.emit({ error: this.microphoneWarning(call) });
      };
    }
    return true;
  }
  private microphoneWarning(call: ActiveCall) {
    return call.stream?.getAudioTracks().some(track => track.enabled && track.muted) ? MIC_BUSY : null;
  }
  private async preparePeer(call: ActiveCall): Promise<RTCPeerConnection | null> {
    if (call.pc) return call.pc;
    const iceServers = this.deps.getIceServers ? await this.deps.getIceServers() : DEFAULT_VOICE_ICE_SERVERS;
    if (!this.current(call) || !call.stream || !this.deps.visible()) return null;
    call.hasRelay = iceServers.some(server => [server.urls].flat().some(url => /^turns?:/i.test(url)));
    const pc = this.deps.createPeer({ iceServers, bundlePolicy: "max-bundle" });
    call.pc = pc;
    for (const track of call.stream.getAudioTracks()) pc.addTrack(track, call.stream);
    pc.onicecandidate = ({ candidate }) => {
      if (candidate?.candidate && this.current(call)) void this.signal("voice-ice", call, { candidate: candidate.toJSON() }).catch(error => this.fail(call, error));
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
        this.markConnected(call);
      } else if (call.established && (pc.connectionState === "failed" || pc.connectionState === "disconnected")) {
        this.recover(call, pc.connectionState === "failed");
      } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        this.fail(call, this.connectionError(call));
      }
    };
    return pc;
  }
  private markConnected(call: ActiveCall) {
    this.clearTimers();
    call.established = true;
    call.recovering = false;
    this.emit({ status: "connected", error: this.microphoneWarning(call) });
  }
  /** A restart that finishes before the old path dies raises no connection event. */
  private finishRecovery(call: ActiveCall) {
    if (this.current(call) && call.recovering && call.pc?.connectionState === "connected") this.markConnected(call);
  }
  /** Switching between Wi-Fi and mobile data needs a new path, not a new call. */
  private recover(call: ActiveCall, now: boolean) {
    if (!call.recovering) {
      call.recovering = true;
      this.emit({ status: "connecting" });
      if (this.timeout) clearTimeout(this.timeout);
      this.timeout = setTimeout(() => this.fail(call, new Error(DROPPED)), this.deps.recoveryMs ?? 25000);
    }
    // The callee answers the caller's restart. Repeat it, as the network may still be away.
    if (call.role === "caller" && !this.disconnected) this.scheduleRestart(call, now ? 0 : this.deps.restartMs ?? 1500);
  }
  private scheduleRestart(call: ActiveCall, delay: number) {
    this.disconnected = setTimeout(() => {
      if (!this.current(call) || !call.recovering) return;
      this.scheduleRestart(call, (this.deps.restartMs ?? 1500) * 4);
      void this.restart(call).catch(error => this.fail(call, error));
    }, delay);
  }
  private async restart(call: ActiveCall): Promise<void> {
    const pc = call.pc;
    if (!pc) return;
    call.receivedDescription = false;
    this.retryHandshake(call);
    const offer = await pc.createOffer({ iceRestart: true });
    if (!this.current(call)) return;
    await pc.setLocalDescription(offer);
    if (this.current(call)) await this.signal("voice-offer", call, { sdp: pc.localDescription?.sdp ?? offer.sdp });
  }
  async call(): Promise<void> {
    if (this.disposed || this.active) return;
    const peer = this.deps.peer();
    if (!peer || peer === this.deps.instanceId || !this.deps.visible()) { this.emit({ status: "error", error: "Sevgilin de birlikte izleme odasına katılmalı." }); return; }
    const call = this.newCall(newPresenceInstanceId(), peer, "caller");
    this.emit({ status: "calling", muted: false, error: null });
    try {
      if (!await this.capture(call)) return;
      this.armTimeout(call);
      this.retryHandshake(call);
      await this.signal("voice-invite", call);
    } catch (error) { this.fail(call, error); }
  }
  async accept(): Promise<void> {
    const call = this.active;
    if (!call || call.role !== "callee" || this.view.status !== "ringing") return;
    this.clearTimers();
    this.emit({ status: "connecting", error: null });
    try {
      if (!await this.capture(call)) return;
      this.armTimeout(call);
      if (!await this.preparePeer(call)) return;
      this.retryHandshake(call);
      await this.signal("voice-accept", call);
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
    this.emit({ muted, error: this.microphoneWarning(this.active) });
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
  private async addCandidate(pc: RTCPeerConnection, candidate: RTCIceCandidateInit) {
    try { await pc.addIceCandidate(candidate); }
    catch (error) {
      // One unusable network interface must not prevent other candidate pairs
      // from connecting. The normal connection deadline still applies.
      if (!(error instanceof Error) || !["OperationError", "TypeError"].includes(error.name)) throw error;
    }
  }
  private async flushCandidates(call: ActiveCall): Promise<void> {
    const pc = call.pc;
    if (!pc?.remoteDescription) return;
    const candidates = call.candidates.splice(0);
    for (const candidate of candidates) {
      if (!this.current(call)) return;
      await this.addCandidate(pc, candidate);
    }
  }
  private async negotiate(call: ActiveCall, message: VoiceSignal): Promise<void> {
    if (message.type === "voice-accept" && call.role === "caller" && !call.offerStarted) {
      call.offerStarted = true;
      this.clearTimers();
      this.emit({ status: "connecting" });
      this.armTimeout(call);
      this.retryHandshake(call);
      const pc = await this.preparePeer(call);
      if (!pc || !this.current(call)) return;
      const offer = await pc.createOffer();
      if (!this.current(call)) return;
      await pc.setLocalDescription(offer);
      if (this.current(call)) await this.signal("voice-offer", call, { sdp: pc.localDescription?.sdp ?? offer.sdp });
    } else if (message.type === "voice-offer" && call.role === "callee" && call.established && call.pc) {
      const pc = call.pc;
      if (iceIdentity(message.sdp) === iceIdentity(pc.remoteDescription?.sdp)) {
        // Our answer to this restart was lost; repeat it instead of renegotiating.
        if (pc.localDescription?.type === "answer") await this.signal("voice-answer", call, { sdp: pc.localDescription.sdp });
        return;
      }
      await pc.setRemoteDescription({ type: "offer", sdp: message.sdp });
      if (!this.current(call)) return;
      const answer = await pc.createAnswer();
      if (!this.current(call)) return;
      await pc.setLocalDescription(answer);
      if (this.current(call)) await this.signal("voice-answer", call, { sdp: pc.localDescription?.sdp ?? answer.sdp });
      this.finishRecovery(call);
    } else if (message.type === "voice-offer" && call.role === "callee" && this.view.status === "connecting" && call.pc && !call.receivedDescription) {
      call.receivedDescription = true;
      const pc = call.pc;
      await pc.setRemoteDescription({ type: "offer", sdp: message.sdp });
      if (!this.current(call)) return;
      await this.flushCandidates(call);
      const answer = await pc.createAnswer();
      if (!this.current(call)) return;
      await pc.setLocalDescription(answer);
      if (this.current(call)) await this.signal("voice-answer", call, { sdp: pc.localDescription?.sdp ?? answer.sdp });
    } else if (message.type === "voice-answer" && call.role === "caller" && call.pc?.localDescription?.type === "offer" && !call.receivedDescription) {
      // A late copy of the previous answer does not belong to this restart.
      if (call.established && iceIdentity(message.sdp) === iceIdentity(call.pc.remoteDescription?.sdp)) return;
      call.receivedDescription = true;
      await call.pc.setRemoteDescription({ type: "answer", sdp: message.sdp });
      if (this.current(call)) await this.flushCandidates(call);
      this.finishRecovery(call);
    } else if (message.type === "voice-ice" && message.candidate) {
      if (!call.pc?.remoteDescription || call.recovering && call.role === "caller" && !call.receivedDescription) {
        if (call.candidates.length >= 64) throw new Error("Sesli bağlantı kurulamadı. Yeniden arayın.");
        call.candidates.push(message.candidate);
      } else await this.addCandidate(call.pc, message.candidate);
    }
  }
}
