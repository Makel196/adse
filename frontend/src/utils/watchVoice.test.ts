import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createVoiceReplayGuard, parseVoiceSignal, shouldKeepOutgoingCall, type VoiceSignal } from "./watchVoice";
import { WatchVoiceSession } from "../services/watchVoiceSession";

const SDP = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=sendrecv\r\n";
const signal = (type: VoiceSignal["type"], extra: Partial<VoiceSignal> = {}): VoiceSignal => ({ v: 1, type, callId: "call-1", from: "a", to: "b", sequence: 1, ...extra });
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
function fakeStream() {
  const track = { kind: "audio", enabled: true, stops: 0, onended: null as (() => void) | null, stop() { this.stops++; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
  return { stream, track };
}
class FakePeer {
  connectionState = "new";
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  onicecandidate: ((event: any) => void) | null = null;
  ontrack: ((event: any) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  candidates: RTCIceCandidateInit[] = [];
  closed = false;
  addTrack() {}
  async createOffer() { return { type: "offer" as const, sdp: SDP }; }
  async createAnswer() { return { type: "answer" as const, sdp: SDP }; }
  async setLocalDescription(description: RTCSessionDescriptionInit) { this.localDescription = description; }
  async setRemoteDescription(description: RTCSessionDescriptionInit) { this.remoteDescription = description; }
  async addIceCandidate(candidate: RTCIceCandidateInit) { this.candidates.push(candidate); }
  close() { this.closed = true; this.connectionState = "closed"; }
  connect() { this.connectionState = "connected"; this.onconnectionstatechange?.(); }
}
function harness(id = "a", target = "b", extra: Record<string, unknown> = {}) {
  const media = fakeStream();
  const sent: VoiceSignal[] = [];
  const peers: FakePeer[] = [];
  let micCalls = 0;
  let remote: MediaStream | null = null;
  const session = new WatchVoiceSession({
    instanceId: id, peer: () => target, visible: () => true,
    getUserMedia: async () => { micCalls++; return media.stream; },
    createPeer: () => { const peer = new FakePeer(); peers.push(peer); return peer as unknown as RTCPeerConnection; },
    send: async message => { sent.push(message); },
    onChange: () => {}, onRemoteStream: value => { remote = value; },
    ...extra,
  });
  return { session, media, sent, peers, get micCalls() { return micCalls; }, get remote() { return remote; } };
}

describe("bounded audio signalling", () => {
  it("accepts only directed, finite protocol envelopes", () => {
    assert.equal(parseVoiceSignal(signal("voice-invite"))?.type, "voice-invite");
    for (const bad of [null, [], {}, signal("voice-invite", { to: "a" }), signal("voice-invite", { sequence: Infinity }), signal("voice-invite", { sequence: 0 }), { ...signal("voice-invite"), v: 2 }]) assert.equal(parseVoiceSignal(bad), null);
  });
  it("rejects video/data descriptions and excessive SDP or ICE candidates", () => {
    assert.ok(parseVoiceSignal(signal("voice-offer", { sdp: SDP })));
    for (const sdp of ["", "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96", SDP + "m=application 9 DTLS/SCTP 5000", SDP + "m=audio 9 UDP/TLS/RTP/SAVPF 111", SDP + "x".repeat(32768)]) assert.equal(parseVoiceSignal(signal("voice-offer", { sdp })), null);
    const candidate = { candidate: "candidate:1 1 UDP 1 192.0.2.1 12345 typ host", sdpMid: "0", sdpMLineIndex: 0 };
    assert.ok(parseVoiceSignal(signal("voice-ice", { candidate })));
    assert.equal(parseVoiceSignal(signal("voice-ice", { candidate: { ...candidate, sdpMLineIndex: 1 } })), null);
    assert.equal(parseVoiceSignal(signal("voice-ice", { candidate: { ...candidate, candidate: "candidate:" + "x".repeat(4096) } })), null);
  });
  it("rejects duplicate/stale sequences within each peer call and chooses one glare winner", () => {
    const accept = createVoiceReplayGuard();
    assert.equal(accept(signal("voice-invite")), true);
    assert.equal(accept(signal("voice-invite")), false);
    assert.equal(accept(signal("voice-accept", { sequence: 3 })), true);
    assert.equal(accept(signal("voice-ice", { sequence: 2 })), false);
    assert.equal(accept(signal("voice-invite", { callId: "another-call" })), true);
    assert.equal(shouldKeepOutgoingCall("a-call", "b-call"), true);
    assert.equal(shouldKeepOutgoingCall("b-call", "a-call"), false);
  });
});

describe("foreground voice resource lifecycle", () => {
  it("rings without opening the recipient microphone and negotiates only after acceptance", async () => {
    let a!: ReturnType<typeof harness>;
    let b!: ReturnType<typeof harness>;
    a = harness("a", "b", { send: async (message: VoiceSignal) => { a.sent.push(message); b.session.receive(message); } });
    b = harness("b", "a", { send: async (message: VoiceSignal) => { b.sent.push(message); a.session.receive(message); } });
    try {
      await a.session.call();
      assert.equal(a.micCalls, 1);
      assert.equal(b.micCalls, 0);
      assert.equal(b.session.state.status, "ringing");
      assert.equal(b.peers.length, 0);
      await b.session.accept();
      await settle(); await settle();
      assert.equal(b.micCalls, 1);
      assert.equal(a.session.state.status, "connecting");
      assert.equal(b.session.state.status, "connecting");
      assert.equal(a.peers[0].remoteDescription?.type, "answer");
      assert.equal(b.peers[0].remoteDescription?.type, "offer");
      a.peers[0].connect(); b.peers[0].connect();
      assert.equal(a.session.state.status, "connected");
      a.session.toggleMute();
      assert.equal(a.media.track.enabled, false);
      assert.equal(b.media.track.enabled, true);
      a.session.hangUp();
      await settle();
      assert.equal(a.media.track.stops, 1);
      assert.equal(b.media.track.stops, 1);
      assert.ok(a.peers[0].closed && b.peers[0].closed);
      assert.equal(a.session.state.status, "idle");
      assert.equal(b.session.state.status, "idle");
    } finally { a.session.dispose(); b.session.dispose(); }
  });
  it("ignores another peer or destination and tombstones a declined invitation", async () => {
    const b = harness("b", "a");
    try {
      b.session.receive(signal("voice-invite", { from: "third-person" }));
      b.session.receive(signal("voice-invite", { to: "other-device", sequence: 2 }));
      assert.equal(b.session.state.status, "idle");
      b.session.receive(signal("voice-invite"));
      assert.equal(b.session.state.status, "ringing");
      b.session.decline();
      b.session.receive(signal("voice-invite", { sequence: 3 }));
      assert.equal(b.session.state.status, "idle");
      assert.equal(b.micCalls, 0);
      assert.equal(b.peers.length, 0);
      await settle();
    } finally { b.session.dispose(); }
  });
  it("queues a bounded ICE candidate until the accepted call has remote SDP", async () => {
    const b = harness("b", "a");
    try {
      b.session.receive(signal("voice-invite"));
      // An offer received before acceptance cannot construct a peer or capture audio.
      b.session.receive(signal("voice-offer", { sequence: 2, sdp: SDP }));
      assert.equal(b.micCalls, 0);
      await b.session.accept();
      b.session.receive(signal("voice-ice", { sequence: 3, candidate: { candidate: "candidate:1 1 UDP 1 192.0.2.1 12345 typ host", sdpMLineIndex: 0 } }));
      assert.equal(b.peers[0].candidates.length, 0);
      b.session.receive(signal("voice-offer", { sequence: 4, sdp: SDP }));
      await settle();
      assert.equal(b.peers[0].candidates.length, 1);
      assert.ok(b.sent.some(message => message.type === "voice-answer"));
    } finally { b.session.dispose(); }
  });
  it("stops a late permission result after hangup or disposal and sends no stale invite", async () => {
    for (const operation of ["hangUp", "dispose"] as const) {
      const pending = deferred<MediaStream>();
      const h = harness("a", "b", { getUserMedia: () => pending.promise });
      const start = h.session.call();
      h.session[operation]();
      pending.resolve(h.media.stream);
      await start; await settle();
      assert.equal(h.media.track.stops, 1);
      assert.equal(h.peers.length, 0);
      assert.equal(h.sent.filter(message => message.type === "voice-invite").length, 0);
      h.session.dispose();
    }
  });
  it("allows a temporary permission-dialog hide, but ends active capture on background", async () => {
    const pending = deferred<MediaStream>();
    let visible = true;
    const h = harness("a", "b", { getUserMedia: () => pending.promise, visible: () => visible });
    try {
      const start = h.session.call();
      visible = false;
      h.session.visibilityHidden();
      visible = true;
      pending.resolve(h.media.stream);
      await start;
      assert.equal(h.media.track.stops, 0);
      assert.equal(h.sent.filter(message => message.type === "voice-invite").length, 1);
      visible = false;
      h.session.visibilityHidden();
      assert.equal(h.media.track.stops, 1);
      assert.equal(h.session.state.status, "idle");
    } finally { h.session.dispose(); }
  });
  it("stops a stream when permission resolves while the app remains hidden", async () => {
    const pending = deferred<MediaStream>();
    let visible = true;
    const h = harness("a", "b", { getUserMedia: () => pending.promise, visible: () => visible });
    try {
      const start = h.session.call();
      visible = false;
      pending.resolve(h.media.stream);
      await start;
      assert.equal(h.media.track.stops, 1);
      assert.equal(h.sent.filter(message => message.type === "voice-invite").length, 0);
    } finally { h.session.dispose(); }
  });
  it("resolves simultaneous outgoing calls deterministically without capturing incoming audio", async () => {
    const h = harness();
    try {
      await h.session.call();
      h.session.receive(signal("voice-invite", { from: "b", to: "a", callId: "0" }));
      assert.equal(h.session.state.status, "ringing");
      assert.equal(h.media.track.stops, 1);
      assert.equal(h.micCalls, 1);
    } finally { h.session.dispose(); }
  });
  it("expires an unanswered call and releases its microphone", async () => {
    const h = harness("a", "b", { timeoutMs: 8 });
    try {
      await h.session.call();
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(h.session.state.status, "error");
      assert.equal(h.media.track.stops, 1);
      assert.ok(h.sent.some(message => message.type === "voice-end"));
    } finally { h.session.dispose(); }
  });
  it("does not create a peer after a cancelled asynchronous relay configuration request", async () => {
    const pending = deferred<RTCIceServer[]>();
    const h = harness("a", "b", { getIceServers: () => pending.promise });
    try {
      await h.session.call();
      const invite = h.sent.find(message => message.type === "voice-invite")!;
      h.session.receive(signal("voice-accept", { callId: invite.callId, from: "b", to: "a" }));
      h.session.hangUp();
      pending.resolve([{ urls: "stun:example.invalid" }]);
      await settle();
      assert.equal(h.peers.length, 0);
      assert.equal(h.media.track.stops, 1);
    } finally { h.session.dispose(); }
  });
  it("ends capture immediately when the microphone track ends externally", async () => {
    const h = harness();
    try {
      await h.session.call();
      h.media.track.onended?.();
      assert.equal(h.session.state.status, "error");
      assert.equal(h.media.track.stops, 1);
      assert.equal(h.media.track.onended, null);
    } finally { h.session.dispose(); }
  });
  it("bounds unaccepted ICE backlog and closes resources on overflow", async () => {
    const b = harness("b", "a");
    try {
      b.session.receive(signal("voice-invite"));
      await b.session.accept();
      for (let sequence = 2; sequence <= 66; sequence++) {
        b.session.receive(signal("voice-ice", { sequence, candidate: { candidate: `candidate:${sequence} 1 UDP 1 192.0.2.1 12345 typ host`, sdpMLineIndex: 0 } }));
      }
      await settle();
      assert.equal(b.session.state.status, "error");
      assert.equal(b.media.track.stops, 1);
      assert.ok(b.peers[0].closed);
      assert.equal(b.peers[0].candidates.length, 0);
    } finally { b.session.dispose(); }
  });
});
