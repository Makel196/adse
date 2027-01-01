import { useCallback, useEffect, useRef, useState } from "react";
import { sendRoomWatch, subscribeRoomWatch } from "@/services/cloudService";
import { WatchVoiceSession, type VoiceView } from "@/services/watchVoiceSession";

interface WatchVoiceOptions {
  enabled: boolean;
  roomId: string | null;
  userId: string | null;
  instanceId: string;
  peerInstanceId: string | null;
}
/** A call may outlive a short signalling drop, but never an unreachable room. */
const ROOM_LOST_MS = 45000;
const IDLE: VoiceView = { status: "idle", muted: false, error: null };

export function useWatchVoice(options: WatchVoiceOptions) {
  const { enabled, roomId, userId } = options;
  const latest = useRef(options);
  latest.current = options;
  const session = useRef<WatchVoiceSession | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [view, setView] = useState<VoiceView>(IDLE);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  // The watch room may reconnect under a new identity; a live call keeps the one it started with.
  const callIdentity = useRef(options.instanceId);
  if (view.status === "idle" || view.status === "error") callIdentity.current = options.instanceId;
  const instanceId = callIdentity.current;
  useEffect(() => {
    if (!enabled || !roomId || !userId) {
      setView(IDLE);
      setNeedsAudioTap(false);
      return;
    }
    let alive = true;
    const visible = () => document.visibilityState === "visible";
    const controller = new WatchVoiceSession({
      instanceId,
      peer: () => latest.current.peerInstanceId,
      visible,
      getUserMedia: () => {
        if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined")
          return Promise.reject(new Error("Bu cihazda sesli görüşme açılamıyor. Güncel ADSE veya Chrome ile deneyin."));
        return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      },
      createPeer: configuration => new RTCPeerConnection(configuration),
      send: signal => sendRoomWatch(roomId, signal),
      onChange: next => { if (alive) setView(next); },
      onRemoteStream: stream => {
        const audio = remoteAudioRef.current;
        if (!audio) return;
        audio.pause();
        audio.srcObject = stream;
        if (alive) setNeedsAudioTap(false);
        if (stream) void audio.play().catch(() => { if (alive && audio.srcObject === stream) setNeedsAudioTap(true); });
      },
    });
    session.current = controller;
    setView(IDLE);
    let unsubscribe: () => void;
    let roomLost: ReturnType<typeof setTimeout> | null = null;
    try {
      unsubscribe = subscribeRoomWatch(roomId, payload => controller.receive(payload), connection => {
        // Audio flows directly between the phones, so a brief drop here must not end the call.
        if (connection === "connected") {
          if (roomLost) clearTimeout(roomLost);
          roomLost = null;
        } else roomLost ??= setTimeout(() => controller.hangUp(), ROOM_LOST_MS);
      });
    } catch {
      alive = false;
      controller.dispose();
      session.current = null;
      setView({ ...IDLE, status: "error", error: "Sesli görüşme başlatılamadı. İzleme odasını yeniden aç." });
      return;
    }
    const audio = remoteAudioRef.current;
    const checkPlayback = () => {
      if (alive && audio?.srcObject) setNeedsAudioTap(audio.paused);
    };
    audio?.addEventListener("pause", checkPlayback);
    audio?.addEventListener("playing", checkPlayback);
    const onHidden = () => { if (!visible()) controller.visibilityHidden(); };
    const onNativeHidden = () => controller.hangUp();
    const onPageHide = () => controller.hangUp();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("adse-app-hidden", onNativeHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      alive = false;
      if (roomLost) clearTimeout(roomLost);
      unsubscribe();
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("adse-app-hidden", onNativeHidden);
      window.removeEventListener("pagehide", onPageHide);
      audio?.removeEventListener("pause", checkPlayback);
      audio?.removeEventListener("playing", checkPlayback);
      controller.dispose();
      if (session.current === controller) session.current = null;
      if (audio) { audio.pause(); audio.srcObject = null; }
    };
  }, [enabled, roomId, userId, instanceId]);
  const call = useCallback(async () => { await session.current?.call(); }, []);
  const accept = useCallback(async () => { await session.current?.accept(); }, []);
  const decline = useCallback(() => session.current?.decline(), []);
  const hangUp = useCallback(() => session.current?.hangUp(), []);
  const toggleMute = useCallback(() => session.current?.toggleMute(), []);
  const resumeAudio = useCallback(async () => {
    const audio = remoteAudioRef.current;
    if (!audio?.srcObject) return;
    const owner = session.current;
    const stream = audio.srcObject;
    try { await audio.play(); if (session.current === owner && audio.srcObject === stream) setNeedsAudioTap(false); }
    catch { if (session.current === owner && audio.srcObject === stream) setNeedsAudioTap(true); }
  }, []);
  return { ...view, call, accept, decline, hangUp, toggleMute, remoteAudioRef, needsAudioTap, resumeAudio };
}
