import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { colors } from "@/constants/theme";
import { createNativeSiteWatchController, supportsNativeSiteWatch, type NativeSiteWatchController, type NativeSiteWatchStatus } from "@/services/nativeSiteWatchService";
import type { SharedPlayerHandle, SharedVideoPlayerProps } from "./SharedVideoPlayer.types";

export const NativeSitePlayer = forwardRef<SharedPlayerHandle, SharedVideoPlayerProps>(function NativeSitePlayer(props, ref) {
  const callbacks = useRef(props); callbacks.current = props;
  const key = JSON.stringify([props.scopeKey, props.sessionId, props.source.url]);
  const active = useRef({ key, alive: true });
  if (active.current.key !== key) active.current = { key, alive: true };
  const controller = useRef<NativeSiteWatchController | null>(null);
  const [status, setStatus] = useState<NativeSiteWatchStatus>("closed");
  const [message, setMessage] = useState("");
  const [bridgeReady, setBridgeReady] = useState(false);
  const supported = typeof navigator !== "undefined" && supportsNativeSiteWatch(navigator.userAgent);
  useEffect(() => {
    const update = () => setBridgeReady(/^[a-f0-9]{32}$/.test(document.documentElement.dataset.introToken ?? ""));
    update(); window.addEventListener("adse-intro-ready", update);
    return () => window.removeEventListener("adse-intro-ready", update);
  }, []);
  useLayoutEffect(() => {
    active.current = { key, alive: true };
    setStatus("closed"); setMessage("");
    callbacks.current.onReadyChange?.(false);
    const isCurrent = () => active.current.alive && active.current.key === key;
    const player = createNativeSiteWatchController({
      url: props.source.url, isCurrent,
      onStatus(next, text) {
        if (!isCurrent()) return;
        setStatus(next); setMessage(text);
        callbacks.current.onReadyChange?.(next === "ready");
        if (next === "ready") callbacks.current.onReady();
      },
      onState(state) { if (isCurrent() && callbacks.current.connected !== false) callbacks.current.onPlayback(state.playing, state.position, state.rate); },
      onLocalStart(state) {
        // The viewer's first real Play unlocks this phone, then follows the host.
        // A host's initial baseline must never replace the shared playback state.
        if (isCurrent() && callbacks.current.connected !== false && callbacks.current.canControl === false)
          callbacks.current.onPlayback(state.playing, state.position, state.rate);
      },
      onClosed(state) { if (isCurrent()) callbacks.current.onClosed?.(state.position, state.rate); },
    });
    controller.current = player;
    return () => {
      if (active.current.key === key) active.current.alive = false;
      player.dispose();
      if (controller.current === player) controller.current = null;
    };
  }, [key, props.source.url]);
  useEffect(() => { if (props.connected === false) controller.current?.close(); }, [props.connected]);
  useImperativeHandle(ref, () => ({
    async play() {
      const player = controller.current;
      if (!player?.isReady() || !player.hasStarted()) throw new Error("Önce film penceresinde Oynat’a dokun.");
      if (!player.apply({ playing: true, position: player.getCurrentTime(), rate: player.getRate() })) throw new Error("Film penceresini yeniden aç.");
    },
    pause() { const player = controller.current; if (player) player.apply({ playing: false, position: player.getCurrentTime(), rate: player.getRate() }); },
    seek(position) { const player = controller.current; if (player) player.apply({ playing: player.isPlaying(), position, rate: player.getRate() }); },
    apply(playback) { controller.current?.apply(playback); },
    getCurrentTime: () => controller.current?.getCurrentTime() ?? 0,
    getDuration: () => 0,
    isPlaying: () => controller.current?.isPlaying() ?? false,
    setVolume() { /* The website retains its own audio controls. */ },
  }));
  const opening = status === "opening";
  return <Surface background={colors.mintSoft} padding={16}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Icon name="film" size={30} /><strong style={{ fontSize: 14 }}>Film penceresi · Deneysel</strong></div>
    <p style={{ margin: "10px 0", fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>İkiniz de film penceresini açıp sitenin Oynat düğmesine bir kez dokunun. Videoyu odaya getiren kişi oynatma, duraklatma, zaman ve hızı yönetir; diğer telefon onu takip eder. Sesli görüşmeyi ADSE’den başlatıp film penceresini açabilirsin. Tam ekran ve ses seviyesi bu telefona özeldir.</p>
    {!supported ? <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.7 }}>Bu özellik ADSE’nin güncel Android uygulamasında kullanılabilir. Tarayıcıda ve eski kurulumlarda film sitesi eşitlenmez.</p> : <>
      <Button fullWidth icon="play-video" disabled={!bridgeReady || props.connected === false || opening} onClick={() => {
        if (!controller.current?.open()) { setStatus("error"); setMessage("Film penceresi açılamadı. Birkaç saniye sonra yeniden dene."); }
      }}>{opening ? "Oynatıcı hazırlanıyor…" : "Bu telefonda film penceresini aç"}</Button>
      {message && <p role={status === "error" ? "alert" : "status"} style={{ margin: "10px 0 0", fontSize: 12, lineHeight: 1.7, color: status === "error" ? colors.danger : colors.textSecondary }}>{message}</p>}
    </>}
    <p style={{ margin: "10px 0 0", fontSize: 11, lineHeight: 1.7, color: colors.textSecondary }}>Her film ve alternatif oynatıcı desteklenmeyebilir. Oynatıcı hazır olmadan ortak kontrol başlamaz. {props.canControl === false ? "Film penceresini kapatman diğer kişinin filmini durdurmaz." : "Film penceresini kapatırsan ortak film duraklar."}</p>
  </Surface>;
});
