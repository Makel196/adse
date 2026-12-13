import { useCallback, useEffect, useRef, useState } from "react";
import type { PartnerId } from "@shared/types";
import { sendRoomWatch, subscribeRoomWatch, WatchTransportError, type CloudConnection } from "@/services/cloudService";
import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import {
  isWatchHost, parseWatchEnvelope, parseWatchSource, shouldAcceptWatchSnapshot, watchPosition, watchMaxPosition,
  type WatchEnvelope, type WatchPeer, type WatchSnapshot, type WatchSource,
} from "@/utils/watchTogether";

interface WatchOptions { enabled: boolean; roomId: string | null; userId: string | null; partner: PartnerId | null }
interface View { scope: string; connection: CloudConnection; snapshot: WatchSnapshot | null; peers: WatchPeer[]; error: string | null; hostGone: boolean; discovering: boolean; foreground: boolean }
interface Run {
  scope: string; active: boolean; roomId: string; userId: string; partner: PartnerId; instanceId: string;
  connection: CloudConnection; snapshot: WatchSnapshot | null; peers: Map<string, WatchPeer>; clock: number;
  holdUntil: number; claimUntil: number; hostGone: boolean; retiredSessions: Set<string>;
  foreground: boolean; receipts: Map<string, { serial: number; userId: string; partner: PartnerId }>;
  transportGeneration: number; outcomeSerial: number;
}
const HOST_TTL = 25000;
const DISCOVERY_MS = 1200;
const CLAIM_MS = 1500;
const initialView = (scope: string, connection: CloudConnection): View => ({ scope, connection, snapshot: null, peers: [], error: null, hostGone: false, discovering: false, foreground: false });
const owns = (run: Run) => isWatchHost(run.snapshot, run.instanceId, run.userId);
function retire(run: Run, session: string) {
  run.retiredSessions.add(session);
  if (run.retiredSessions.size > 128) run.retiredSessions.delete(run.retiredSessions.values().next().value!);
}
function pauseLocal(run: Run) {
  if (!run.snapshot) return;
  const now = Date.now();
  run.snapshot = { ...run.snapshot, playing: false, position: watchPosition(run.snapshot, now), receivedAt: now };
}

export function useWatchTogether({ enabled, roomId, userId, partner }: WatchOptions) {
  const scope = JSON.stringify([enabled, roomId, userId, partner]);
  const identity = useRef({ scope: "", id: "" });
  if (identity.current.scope !== scope) identity.current = { scope, id: newPresenceInstanceId() };
  const instanceId = identity.current.id;
  const outgoingSerial = useRef(0);
  const scopeRef = useRef(scope); scopeRef.current = scope;
  const runRef = useRef<Run | null>(null);
  const [view, setView] = useState<View>(() => initialView(scope, enabled ? "connecting" : "offline"));
  const current = useCallback((run: Run) => run.active && scopeRef.current === run.scope && runRef.current === run, []);
  const show = useCallback((run: Run, error?: string | null) => {
    if (!current(run)) return;
    setView(previous => ({
      scope: run.scope, connection: run.connection, snapshot: run.snapshot, hostGone: run.hostGone, foreground: run.foreground,
      discovering: Date.now() < run.holdUntil,
      peers: [...run.peers.values()], error: error === undefined ? (previous.scope === run.scope ? previous.error : null) : error,
    }));
  }, [current]);
  const envelope = useCallback((run: Run, type: WatchEnvelope["type"], snapshot?: WatchSnapshot): WatchEnvelope => ({
    version: 2, type, from: run.instanceId, serial: ++outgoingSerial.current, userId: run.userId, partner: run.partner,
    ...(type === "watch-leave" && run.snapshot ? { sessionId: run.snapshot.sessionId } : {}), ...(snapshot ? { snapshot } : {}),
  }), []);
  const send = useCallback(async (run: Run, message: WatchEnvelope) => {
    if (!current(run) || run.connection !== "connected" || !run.foreground && message.type !== "watch-leave") throw new WatchTransportError("WATCH_NOT_READY");
    const transport = run.transportGeneration;
    const acceptsOutcome = () => current(run) && run.connection === "connected" && transport === run.transportGeneration && message.serial >= run.outcomeSerial;
    try {
      await sendRoomWatch(run.roomId, message);
      if (acceptsOutcome()) { run.outcomeSerial = message.serial; show(run, null); }
    } catch (cause) {
      if (acceptsOutcome()) { run.outcomeSerial = message.serial; show(run, cause instanceof Error ? cause.message : "İzleme mesajı iletilemedi."); }
      throw cause;
    }
  }, [current, show]);
  const shareSnapshot = useCallback((run: Run) => {
    if (!run.snapshot || !owns(run) || !run.foreground || run.connection !== "connected" || !current(run)) return;
    const now = Date.now();
    const fresh = { ...run.snapshot, position: watchPosition(run.snapshot, now), receivedAt: now, sequence: run.snapshot.sequence + 1 };
    run.snapshot = fresh;
    show(run);
    void send(run, envelope(run, "watch-state", fresh)).catch(() => {});
  }, [current, envelope, send, show]);

  useEffect(() => {
    if (!enabled || !roomId || !userId || !partner) {
      runRef.current = null;
      setView(initialView(scope, "offline"));
      return;
    }
    const run: Run = { scope, active: true, roomId, userId, partner, instanceId, connection: "connecting", snapshot: null, peers: new Map(), clock: 0, holdUntil: 0, claimUntil: 0, hostGone: false, retiredSessions: new Set(), foreground: document.visibilityState === "visible", receipts: new Map(), transportGeneration: 0, outcomeSerial: 0 };
    runRef.current = run;
    show(run, null);
    let discoveryTimer: ReturnType<typeof setTimeout> | null = null;
    const discover = () => {
      run.holdUntil = Date.now() + DISCOVERY_MS;
      if (discoveryTimer !== null) clearTimeout(discoveryTimer);
      discoveryTimer = setTimeout(() => { discoveryTimer = null; show(run); }, DISCOVERY_MS);
    };
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeRoomWatch(roomId, payload => {
        if (!current(run)) return;
        const message = parseWatchEnvelope(payload);
        if (!message || message.from === instanceId) return;
        if (!run.foreground && message.type !== "watch-leave") return;
        const ownerMessage = !!run.snapshot && message.from === run.snapshot.hostId && message.userId === run.snapshot.hostUserId && message.partner === run.snapshot.hostPartner;
        const knownPeer = run.receipts.get(message.from);
        if (knownPeer && (knownPeer.userId !== message.userId || knownPeer.partner !== message.partner) || run.snapshot?.hostId === message.from && !ownerMessage) return;
        if (knownPeer && message.serial <= knownPeer.serial) return;
        run.receipts.set(message.from, { serial: message.serial, userId: message.userId, partner: message.partner });
        if (run.receipts.size > 128) {
          const oldest = [...run.receipts.keys()].find(key => key !== run.snapshot?.hostId)!;
          run.receipts.delete(oldest); run.peers.delete(oldest);
        }
        if (message.type === "watch-leave") {
          if (ownerMessage && message.sessionId !== run.snapshot!.sessionId) return;
          run.peers.delete(message.from);
          if (ownerMessage) { run.hostGone = true; pauseLocal(run); }
          show(run);
          return;
        }
        run.peers.set(message.from, { instanceId: message.from, userId: message.userId, partner: message.partner, lastSeen: Date.now() });
        if (ownerMessage) run.hostGone = false;
        if (message.type === "watch-state" && message.snapshot) {
          const incoming = message.snapshot;
          if (shouldAcceptWatchSnapshot(run.snapshot, incoming, {
            hostGone: run.hostGone,
            competingClaim: Date.now() < run.claimUntil,
            retiredSessions: run.retiredSessions,
          })) {
            const previous = run.snapshot;
            if (previous && previous.sessionId !== incoming.sessionId) retire(run, previous.sessionId);
            if (!previous) run.claimUntil = Date.now() + CLAIM_MS;
            run.clock = Math.max(run.clock, incoming.revision);
            run.snapshot = incoming;
            run.hostGone = false;
            run.holdUntil = 0;
            show(run, null);
          } else show(run);
        } else {
          show(run);
          if (message.type === "watch-request") void send(run, envelope(run, "watch-hello")).catch(() => {});
          // A viewer may announce presence or ask for sync, but cannot relay host state.
          shareSnapshot(run);
        }
      }, connection => {
        if (!current(run)) return;
        const wasConnected = run.connection === "connected";
        if (run.connection !== connection) run.transportGeneration++;
        run.connection = connection;
        if (connection === "connected" && !wasConnected) {
          // Retain the previous owner and heartbeat TTL while the socket reconnects.
          discover();
          show(run, null);
          if (run.foreground) void send(run, envelope(run, "watch-request")).catch(() => {});
        } else show(run, connection === "error" ? "Birlikte izleme bağlantısı kesildi." : undefined);
      });
    } catch (cause) {
      run.connection = "error";
      show(run, cause instanceof Error ? cause.message : "İzleme odasına bağlanılamadı.");
    }
    let ticks = 0;
    const timer = window.setInterval(() => {
      if (!current(run)) return;
      const now = Date.now();
      let expired = false;
      for (const [key, peer] of run.peers) {
        if (now - peer.lastSeen > HOST_TTL) {
          run.peers.delete(key); expired = true;
          if (run.snapshot?.hostId === key && !owns(run)) { run.hostGone = true; pauseLocal(run); }
        }
      }
      if (expired) show(run);
      if (!run.foreground || run.connection !== "connected" || document.visibilityState !== "visible") return;
      ticks += 1;
      if (ticks % 2 === 0) void send(run, envelope(run, "watch-hello")).catch(() => {});
      if (owns(run) && now >= run.holdUntil) shareSnapshot(run);
    }, 5000);
    let hiddenAnnounced = false;
    const hidden = () => {
      if (!current(run) || hiddenAnnounced) return;
      hiddenAnnounced = true;
      run.foreground = false;
      if (owns(run) && run.snapshot) {
        pauseLocal(run);
        run.snapshot = { ...run.snapshot, revision: ++run.clock, sequence: 1 };
      }
      show(run);
      if (run.connection === "connected") void send(run, envelope(run, "watch-leave")).catch(() => {});
    };
    const visible = () => {
      if (document.visibilityState !== "visible") { hidden(); return; }
      hiddenAnnounced = false;
      run.foreground = true;
      if (!current(run) || run.connection !== "connected") return;
      discover();
      show(run);
      void send(run, envelope(run, "watch-request")).catch(() => {});
      if (owns(run)) shareSnapshot(run);
    };
    // Android can temporarily pause a WebView without changing document.visibilityState.
    const resumed = () => { if (hiddenAnnounced && document.visibilityState === "visible") visible(); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("adse-app-resumed", resumed);
    window.addEventListener("pageshow", resumed);
    window.addEventListener("adse-app-hidden", hidden);
    window.addEventListener("pagehide", hidden);
    return () => {
      if (run.active && run.connection === "connected") void sendRoomWatch(roomId, envelope(run, "watch-leave")).catch(() => {});
      run.active = false;
      window.clearInterval(timer);
      if (discoveryTimer !== null) clearTimeout(discoveryTimer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("adse-app-resumed", resumed);
      window.removeEventListener("pageshow", resumed);
      window.removeEventListener("adse-app-hidden", hidden);
      window.removeEventListener("pagehide", hidden);
      unsubscribe();
      if (runRef.current === run) runRef.current = null;
    };
  }, [enabled, roomId, userId, partner, scope, instanceId, current, envelope, send, shareSnapshot, show]);

  const requireRun = useCallback((): Run => {
    const run = runRef.current;
    if (!run || !current(run) || !run.foreground || run.connection !== "connected") throw new WatchTransportError("WATCH_NOT_READY");
    return run;
  }, [current]);
  const shareSource = useCallback(async (input: WatchSource) => {
    const run = requireRun();
    if (Date.now() < run.holdUntil) throw new Error("Odadaki videoyu kontrol ediyoruz. Birazdan yeniden deneyebilirsin.");
    if (run.snapshot && !owns(run) && !run.hostGone) throw new Error("Videoyu yalnızca izleme odasının yöneticisi değiştirebilir.");
    const source = parseWatchSource(input.url);
    const newClaim = !run.snapshot || run.hostGone;
    if (run.snapshot) retire(run, run.snapshot.sessionId);
    const snapshot: WatchSnapshot = {
      sessionId: newPresenceInstanceId(), source, playing: false, position: 0, rate: 1,
      revision: ++run.clock, controllerId: instanceId, hostId: instanceId, hostUserId: run.userId, hostPartner: run.partner,
      receivedAt: Date.now(), sequence: 1,
    };
    run.snapshot = snapshot;
    run.hostGone = false;
    if (newClaim) run.claimUntil = Date.now() + CLAIM_MS;
    show(run, null);
    await send(run, envelope(run, "watch-state", snapshot));
  }, [envelope, instanceId, requireRun, send, show]);
  const updatePlayback = useCallback(async (playing: boolean, position: number, rate?: number) => {
    const run = requireRun();
    const previous = run.snapshot;
    if (!previous) throw new Error("Önce birlikte izleyeceğiniz videoyu seç.");
    if (!owns(run)) throw new Error("Oynatma kontrolü izleme odasının yöneticisinde.");
    if (!Number.isFinite(position) || position < 0 || position > watchMaxPosition(previous.source)) throw new Error("Geçerli bir video süresi seç.");
    const nextRate = rate ?? previous.rate;
    if (!Number.isFinite(nextRate) || nextRate < 0.25 || nextRate > 2) throw new Error("Geçerli bir oynatma hızı seç.");
    if (previous.playing === playing && previous.rate === nextRate && Math.abs(watchPosition(previous) - position) < 0.65) return;
    const snapshot: WatchSnapshot = { ...previous, playing, position, rate: nextRate, revision: ++run.clock, receivedAt: Date.now(), sequence: 1 };
    run.snapshot = snapshot;
    show(run, null);
    await send(run, envelope(run, "watch-state", snapshot));
  }, [envelope, requireRun, send, show]);
  const requestSync = useCallback(async () => {
    const run = requireRun();
    if (owns(run)) shareSnapshot(run);
    await send(run, envelope(run, "watch-request"));
  }, [envelope, requireRun, send, shareSnapshot]);
  const visible = view.scope === scope ? view : initialView(scope, enabled ? "connecting" : "offline");
  const isHost = isWatchHost(visible.snapshot, instanceId, userId);
  const hostPresent = visible.foreground && visible.connection === "connected" && !!visible.snapshot && (isHost || !visible.hostGone && visible.peers.some(peer => peer.instanceId === visible.snapshot!.hostId && peer.userId === visible.snapshot!.hostUserId && peer.partner === visible.snapshot!.hostPartner));
  const canShare = visible.foreground && visible.connection === "connected" && !visible.discovering && (!visible.snapshot || isHost || visible.hostGone);
  return { scope, instanceId, connection: visible.connection, snapshot: visible.snapshot, error: visible.error, peers: visible.peers, isHost, hostPresent, canShare, shareSource, updatePlayback, requestSync };
}
