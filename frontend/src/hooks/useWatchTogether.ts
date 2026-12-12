import { useCallback, useEffect, useRef, useState } from "react";
import type { PartnerId } from "@shared/types";
import { sendRoomWatch, subscribeRoomWatch, type CloudConnection } from "@/services/cloudService";
import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import {
  parseWatchEnvelope, parseWatchSource, shouldAcceptWatchSnapshot, watchPosition, watchMaxPosition,
  type WatchEnvelope, type WatchPeer, type WatchSnapshot, type WatchSource,
} from "@/utils/watchTogether";

interface WatchOptions { enabled: boolean; roomId: string | null; userId: string | null; partner: PartnerId | null }
interface View { scope: string; connection: CloudConnection; snapshot: WatchSnapshot | null; peers: WatchPeer[]; error: string | null }
interface Run {
  scope: string; active: boolean; roomId: string; userId: string; partner: PartnerId; instanceId: string;
  connection: CloudConnection; snapshot: WatchSnapshot | null; peers: Map<string, WatchPeer>; clock: number; holdUntil: number;
}
const initialView = (scope: string, connection: CloudConnection): View => ({ scope, connection, snapshot: null, peers: [], error: null });

export function useWatchTogether({ enabled, roomId, userId, partner }: WatchOptions) {
  const [instanceId] = useState(newPresenceInstanceId);
  const scope = JSON.stringify([enabled, roomId, userId, partner]);
  const scopeRef = useRef(scope); scopeRef.current = scope;
  const runRef = useRef<Run | null>(null);
  const [view, setView] = useState<View>(() => initialView(scope, enabled ? "connecting" : "offline"));
  const current = useCallback((run: Run) => run.active && scopeRef.current === run.scope && runRef.current === run, []);
  const show = useCallback((run: Run, error?: string | null) => {
    if (!current(run)) return;
    setView(previous => ({
      scope: run.scope, connection: run.connection, snapshot: run.snapshot,
      peers: [...run.peers.values()], error: error === undefined ? (previous.scope === run.scope ? previous.error : null) : error,
    }));
  }, [current]);
  const envelope = useCallback((run: Run, type: WatchEnvelope["type"], snapshot?: WatchSnapshot): WatchEnvelope => ({
    version: 1, type, from: run.instanceId, userId: run.userId, partner: run.partner, ...(snapshot ? { snapshot } : {}),
  }), []);
  const send = useCallback(async (run: Run, message: WatchEnvelope) => {
    if (!current(run) || run.connection !== "connected") throw new Error("Birlikte izleme bağlantısını bekle.");
    try {
      await sendRoomWatch(run.roomId, message);
      if (!current(run)) return;
    } catch (cause) {
      if (current(run)) show(run, cause instanceof Error ? cause.message : "İzleme mesajı iletilemedi.");
      throw cause;
    }
  }, [current, show]);
  const shareSnapshot = useCallback((run: Run) => {
    if (!run.snapshot || run.connection !== "connected" || !current(run)) return;
    const now = Date.now();
    const fresh = { ...run.snapshot, position: watchPosition(run.snapshot, now), receivedAt: now };
    if (fresh.controllerId === run.instanceId) {
      fresh.sequence += 1;
      run.snapshot = fresh;
      show(run);
    }
    void send(run, envelope(run, "watch-state", fresh)).catch(() => {});
  }, [current, envelope, send, show]);

  useEffect(() => {
    if (!enabled || !roomId || !userId || !partner) {
      runRef.current = null;
      setView(initialView(scope, "offline"));
      return;
    }
    const run: Run = { scope, active: true, roomId, userId, partner, instanceId, connection: "connecting", snapshot: null, peers: new Map(), clock: 0, holdUntil: 0 };
    runRef.current = run;
    show(run, null);
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeRoomWatch(roomId, payload => {
        if (!current(run)) return;
        const message = parseWatchEnvelope(payload);
        if (!message || message.from === instanceId) return;
        if (message.type === "watch-leave") {
          run.peers.delete(message.from);
          show(run);
          return;
        }
        run.peers.set(message.from, { instanceId: message.from, userId: message.userId, partner: message.partner, lastSeen: Date.now() });
        if (message.type === "watch-state" && message.snapshot) {
          run.clock = Math.max(run.clock, message.snapshot.revision);
          if (shouldAcceptWatchSnapshot(run.snapshot, message.snapshot)) {
            run.snapshot = message.snapshot;
            run.holdUntil = 0;
            show(run, null);
          } else show(run);
        } else {
          show(run);
          if (message.type === "watch-request")
            void send(run, envelope(run, "watch-hello")).catch(() => {});
          shareSnapshot(run);
        }
      }, connection => {
        if (!current(run)) return;
        const wasConnected = run.connection === "connected";
        run.connection = connection;
        if (connection === "connected" && !wasConnected) {
          run.peers.clear();
          run.holdUntil = Date.now() + 1200;
          show(run, null);
          void send(run, envelope(run, "watch-request")).catch(() => {});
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
        if (now - peer.lastSeen > 25000) { run.peers.delete(key); expired = true; }
      }
      if (expired) show(run);
      if (run.connection !== "connected" || document.visibilityState !== "visible") return;
      ticks += 1;
      if (ticks % 2 === 0) void send(run, envelope(run, "watch-hello")).catch(() => {});
      if (run.snapshot?.controllerId === instanceId && now >= run.holdUntil) shareSnapshot(run);
    }, 5000);
    const visible = () => {
      if (!current(run) || document.visibilityState !== "visible" || run.connection !== "connected") return;
      run.holdUntil = Date.now() + 1200;
      void send(run, envelope(run, "watch-request")).catch(() => {});
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      if (run.active && run.connection === "connected")
        void sendRoomWatch(roomId, envelope(run, "watch-leave")).catch(() => {});
      run.active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      unsubscribe();
      if (runRef.current === run) runRef.current = null;
    };
  }, [enabled, roomId, userId, partner, scope, instanceId, current, envelope, send, shareSnapshot, show]);

  const requireRun = useCallback((): Run => {
    const run = runRef.current;
    if (!run || !current(run) || run.connection !== "connected") throw new Error("Önce birlikte izleme odasına bağlan.");
    return run;
  }, [current]);
  const shareSource = useCallback(async (input: WatchSource) => {
    const run = requireRun();
    const source = parseWatchSource(input.url);
    const snapshot: WatchSnapshot = {
      sessionId: newPresenceInstanceId(), source, playing: false, position: 0, rate: 1,
      revision: ++run.clock, controllerId: instanceId, receivedAt: Date.now(), sequence: 1,
    };
    run.snapshot = snapshot;
    show(run, null);
    await send(run, envelope(run, "watch-state", snapshot));
  }, [envelope, instanceId, requireRun, send, show]);
  const updatePlayback = useCallback(async (playing: boolean, position: number, rate?: number) => {
    const run = requireRun();
    const previous = run.snapshot;
    if (!previous) throw new Error("Önce birlikte izleyeceğiniz videoyu seç.");
    if (!Number.isFinite(position) || position < 0 || position > watchMaxPosition(previous.source)) throw new Error("Geçerli bir video süresi seç.");
    const nextRate = rate ?? previous.rate;
    if (!Number.isFinite(nextRate) || nextRate < 0.25 || nextRate > 2) throw new Error("Geçerli bir oynatma hızı seç.");
    if (previous.playing === playing && previous.rate === nextRate && Math.abs(watchPosition(previous) - position) < 0.65) return;
    const snapshot: WatchSnapshot = { ...previous, playing, position, rate: nextRate, revision: ++run.clock, controllerId: instanceId, receivedAt: Date.now(), sequence: 1 };
    run.snapshot = snapshot;
    show(run, null);
    await send(run, envelope(run, "watch-state", snapshot));
  }, [envelope, instanceId, requireRun, send, show]);
  const requestSync = useCallback(async () => {
    const run = requireRun();
    if (run.snapshot?.controllerId === instanceId) shareSnapshot(run);
    await send(run, envelope(run, "watch-request"));
  }, [envelope, instanceId, requireRun, send, shareSnapshot]);
  const visible = view.scope === scope ? view : initialView(scope, enabled ? "connecting" : "offline");
  return { scope, instanceId, connection: visible.connection, snapshot: visible.snapshot, error: visible.error, peers: visible.peers, shareSource, updatePlayback, requestSync };
}
