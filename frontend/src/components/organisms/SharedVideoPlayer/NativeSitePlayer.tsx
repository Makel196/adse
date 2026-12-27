import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { supportsPublicVideoPages, createNativeSiteWatchController, observeNativeSiteSlot, supportsInlineNativeSiteWatch, supportsNativeSiteWatch, supportsNativeSiteCast, type NativeSiteCastStatus, type NativeSitePresentation, type NativeSiteWatchController, type NativeSiteWatchStatus } from "@/services/nativeSiteWatchService";
import type { SharedPlayerHandle, SharedVideoPlayerProps } from "./SharedVideoPlayer.types";
import { isPlayEdition } from "@/services/nativePlayerRuntime";
import { WatchPlayerChrome } from "./WatchPlayerChrome";
import { isLegacyFilmUrl } from "@/utils/watchTogether";

export const NativeSitePlayer = forwardRef<SharedPlayerHandle, SharedVideoPlayerProps>(function NativeSitePlayer(props, ref) {
  const callbacks = useRef(props); callbacks.current = props;
  const key = JSON.stringify([props.scopeKey, props.sessionId, props.source.url]);
  const active = useRef({ key, alive: true });
  if (active.current.key !== key) active.current = { key, alive: true };
  const controller = useRef<NativeSiteWatchController | null>(null);
  const slot = useRef<HTMLDivElement | null>(null);
  const slotObserver = useRef<ReturnType<typeof observeNativeSiteSlot> | null>(null);
  const readiness = useRef(false);
  const currentPresentation = useRef<NativeSitePresentation | null>(null);
  const castAttempt = useRef<"opening" | "connected" | "closed">("closed");
  const [status, setStatus] = useState<NativeSiteWatchStatus>("closed");
  const [presentation, setPresentation] = useState<NativeSitePresentation | null>(null);
  const [message, setMessage] = useState("");
  const [bridgeReady, setBridgeReady] = useState(false);
  const [cast, setCast] = useState<{ status: NativeSiteCastStatus; message: string } | null>(null);
  const supported = typeof navigator !== "undefined" && supportsNativeSiteWatch(navigator.userAgent);
  const compatible = isLegacyFilmUrl(props.source.url) || typeof navigator !== "undefined" && supportsPublicVideoPages(navigator.userAgent);
  const inline = compatible && typeof navigator !== "undefined" && supportsInlineNativeSiteWatch(navigator.userAgent);
  const castSupported = typeof navigator !== "undefined" && supportsNativeSiteCast(navigator.userAgent);
  useEffect(() => {
    const update = () => { setBridgeReady(/^[a-f0-9]{32}$/.test(document.documentElement.dataset.introToken ?? "")); slotObserver.current?.refresh(); };
    update(); window.addEventListener("adse-intro-ready", update);
    return () => window.removeEventListener("adse-intro-ready", update);
  }, []);
  useLayoutEffect(() => {
    active.current = { key, alive: true };
    setStatus("closed"); setMessage(""); setPresentation(null); setCast(null);
    readiness.current = false; currentPresentation.current = null;
    castAttempt.current = "closed";
    callbacks.current.onReadyChange?.(false);
    callbacks.current.onPresentationChange?.(null);
    const isCurrent = () => active.current.alive && active.current.key === key;
    function setPlayable(value: boolean) {
      if (readiness.current === value) return;
      readiness.current = value;
      callbacks.current.onReadyChange?.(value);
      if (value) callbacks.current.onReady();
    }
    const player = createNativeSiteWatchController({
      url: props.source.url, isCurrent,
      canControl: () => callbacks.current.canControl !== false,
      onStatus(next, text, view = null) {
        if (!isCurrent()) return;
        setStatus(next); setMessage(text);
        if (next !== "ready") { setCast(null); castAttempt.current = "closed"; }
        if (view !== currentPresentation.current) {
          currentPresentation.current = view; setPresentation(view);
          callbacks.current.onPresentationChange?.(view);
        }
        // "ready" can mean metadata only. Do not drive the room clock until
        // this WebView reports a locally started video.
        if (next !== "ready") setPlayable(false);
        else if (view === "player" || view === "fullscreen") setPlayable(true);
        slotObserver.current?.refresh();
      },
      onState(state) {
        if (!isCurrent() || callbacks.current.connected === false || !controller.current?.hasStarted()) return;
        setPlayable(true);
        callbacks.current.onPlayback(state.playing, state.position, state.rate);
      },
      onSync() { if (isCurrent() && callbacks.current.connected !== false) callbacks.current.chrome?.onSync(); },
      onDockRequest() { if (isCurrent()) centerPlayer(); },
      onCastStatus(status, message) {
        if (!isCurrent()) return;
        setCast({ status, message });
        if (status === "opening") castAttempt.current = "opening";
        else if (status === "connected") {
          const firstConnection = castAttempt.current === "opening";
          castAttempt.current = "connected";
          if (firstConnection && callbacks.current.connected !== false) callbacks.current.chrome?.onSync();
        } else castAttempt.current = "closed";
      },
      onLocalStart(state) {
        // The viewer's first real Play unlocks this phone, then follows the host.
        // A host's initial baseline must never replace the shared playback state.
        if (!isCurrent() || callbacks.current.connected === false) return;
        setPlayable(true);
        if (callbacks.current.canControl === false)
          callbacks.current.onPlayback(state.playing, state.position, state.rate);
      },
      onClosed(state) { if (isCurrent()) callbacks.current.onClosed?.(state.position, state.rate); },
    });
    controller.current = player;
    return () => {
      if (active.current.key === key) active.current.alive = false;
      readiness.current = false;
      player.dispose();
      if (controller.current === player) controller.current = null;
    };
  }, [key, props.source.url]);
  useEffect(() => {
    const owner = controller.current;
    if (!inline || !slot.current || !owner) return;
    const observer = observeNativeSiteSlot(slot.current, geometry => owner.layout(geometry), () => callbacks.current.canControl !== false);
    slotObserver.current = observer;
    return () => {
      observer.dispose(); owner.hideLayout();
      if (slotObserver.current === observer) slotObserver.current = null;
    };
  }, [key, inline]);
  useEffect(() => { slotObserver.current?.refresh(); }, [props.canControl]);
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
    getDuration: () => controller.current?.getDuration() ?? 0,
    isPlaying: () => controller.current?.isPlaying() ?? false,
    setVolume(volume, userInitiated = false) { controller.current?.setVolume(volume, userInitiated); },
  }));
  const opening = status === "opening";
  function centerPlayer() {
    if (inline) slot.current?.scrollIntoView({ block: "center", behavior: "instant" });
    slotObserver.current?.refresh();
  }
  function open() {
    // Bring the target into the sheet's visible scroll area before the site covers it.
    // The native open itself remains synchronous with this real tap.
    centerPlayer();
    if (!controller.current?.open()) { setStatus("error"); setMessage("Film penceresi açılamadı. Birkaç saniye sonra yeniden dene."); }
  }
  function toggleFullscreen() {
    if (!controller.current?.fullscreen()) setMessage("Tam ekran açılamadı. Oynatıcı hazır olduğunda yeniden dene.");
  }
  function castCurrentVideo() {
    if (!active.current.alive || active.current.key !== key || props.connected === false) return;
    if (!controller.current?.cast()) {
      castAttempt.current = "closed";
      setCast({ status: "error", message: "TV’ye göndermek için önce bu telefonda filmi açıp Oynat’a dokun. Ardından TV düğmesini yeniden dene." });
    }
  }
  const chrome = props.chrome && { ...props.chrome, onCast: castSupported ? castCurrentVideo : undefined };
  const castReadout = cast && <p data-native-site-cast-status={cast.status} role={cast.status === "error" ? "alert" : "status"}
    style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: cast.status === "error" ? colors.danger : colors.textSecondary }}>{cast.message || (cast.status === "opening" ? "TV seçimi açılıyor…" : cast.status === "connected" ? "Film TV’de oynatılıyor." : cast.status === "disconnected" ? "TV bağlantısı sona erdi." : "TV bağlantısı kurulamadı.")}</p>;
  const docked = presentation === "player" || presentation === "fullscreen";
  if (inline) return <div data-native-site-player style={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
    <Squircle radius={radii.media} background={docked ? "#101014" : colors.mintSoft} clip style={{ width: "100%", minWidth: 0 }}>
    <Squircle radius={radii.media} background={docked ? "#101014" : colors.mintSoft} clip style={{ width: "100%", aspectRatio: "16 / 9", position: "relative", overflow: "hidden", minHeight: docked ? undefined : 195 }}>
      {/* The Android view docks only if the element under the slot's center belongs
          to this slot. Keep the launcher inside so it cannot mask its own target. */}
      <div ref={slot} data-native-site-slot role="group" aria-label="Birlikte izlediğimiz filmin oynatıcı alanı" aria-hidden={docked}
        style={{ position: "absolute", inset: 0 }}>
        {!docked && <div style={{ display: "grid", alignContent: "center", gap: 9, textAlign: "center", minHeight: "100%", position: "relative", padding: 14 }}>
          <strong style={{ fontSize: 14, overflowWrap: "anywhere" }}>{props.canControl === false ? "İzleme odasına katıldın" : "Film odada hazır"}</strong>
          <span style={{ fontSize: 12, lineHeight: 1.5, color: colors.textSecondary }}>{props.canControl === false
            ? "Bu telefonda da filmi aç ve Oynat’a dokun. ADSE seni yöneticinin izlediği sahneye götürür."
            : "Filmi burada açıp Oynat’a dokun. Diğer telefon sana eşitlenecek."}</span>
          <Button fullWidth icon="play-video" disabled={!bridgeReady || props.connected === false || opening} onClick={open}>{opening ? "Oynatıcı hazırlanıyor…" : "Filmi bu telefonda aç"}</Button>
        </div>}
      </div>
    </Squircle>
    {docked && presentation !== "fullscreen" && chrome && <WatchPlayerChrome chrome={chrome} canControl={props.canControl} connected={props.connected} onFullscreen={toggleFullscreen} castLabel={castSupported ? "Filmi TV’ye gönder" : undefined} />}
    </Squircle>
    {!docked && <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.textSecondary, overflowWrap: "anywhere" }}>
      <strong>{props.source.url.split("/")[2]}</strong>
      {props.source.kind === "site" && " · Farklı bir kaynak için film sayfasında “Oynatıcı seç”e dokun."}
      {!bridgeReady && " Android bağlantısı bekleniyor. Düğme açılmazsa ADSE’yi güncelleyip yeniden aç."}
    </p>}
    {presentation === "player" && <Button fullWidth variant="secondary" size="sm" onClick={() => controller.current?.close()}>Oynatıcıyı değiştir veya yeniden aç</Button>}
    {docked && !props.chrome && <Button fullWidth variant="secondary" disabled={status !== "ready" || props.connected === false} onClick={toggleFullscreen}>{presentation === "fullscreen" ? "Tam ekrandan çık" : "Bu telefonda tam ekran"}</Button>}
    {message && !(docked && status === "ready") && <p role={status === "error" ? "alert" : "status"} style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: status === "error" ? colors.danger : colors.textSecondary }}>{message}</p>}
    {castReadout}
  </div>;
  if (typeof navigator !== "undefined" && isPlayEdition(navigator.userAgent)) return <Surface background={colors.mintSoft} padding={16}>
    <p role="status" style={{ margin: 0, fontSize: 13, lineHeight: 1.7 }}>Bu bağlantı bir web sayfası ve ADSE oynatıcısında açılamıyor. Birlikte izlemek için YouTube veya doğrudan video bağlantısı seçin.</p>
  </Surface>;
  return <><Surface background={colors.mintSoft} padding={16}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Icon name="film" size={30} /><strong style={{ fontSize: 14 }}>Film penceresi · Deneysel</strong></div>
    <p style={{ margin: "10px 0", fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>İkiniz de film penceresini açıp sitenin Oynat düğmesine bir kez dokunun. Videoyu odaya getiren kişi oynatma, duraklatma, zaman ve hızı yönetir; diğer telefon onu takip eder. Sesli görüşmeyi ADSE’den başlatıp film penceresini açabilirsin. Tam ekran ve ses seviyesi bu telefona özeldir.</p>
    {!supported || !compatible ? <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.7 }}>Bu özellik ADSE’nin güncel Android uygulamasında kullanılabilir. Tarayıcıda ve eski kurulumlarda film sitesi eşitlenmez.</p> : <>
      <Button fullWidth icon="play-video" disabled={!bridgeReady || props.connected === false || opening} onClick={open}>{opening ? "Oynatıcı hazırlanıyor…" : "Bu telefonda film penceresini aç"}</Button>
      {message && <p role={status === "error" ? "alert" : "status"} style={{ margin: "10px 0 0", fontSize: 12, lineHeight: 1.7, color: status === "error" ? colors.danger : colors.textSecondary }}>{message}</p>}
    </>}
    <p style={{ margin: "10px 0 0", fontSize: 11, lineHeight: 1.7, color: colors.textSecondary }}>Her film ve alternatif oynatıcı desteklenmeyebilir. Oynatıcı hazır olmadan ortak kontrol başlamaz. {props.canControl === false ? "Film penceresini kapatman diğer kişinin filmini durdurmaz." : "Film penceresini kapatırsan ortak film duraklar."}</p>
  </Surface>{props.chrome && status === "ready" && chrome && <WatchPlayerChrome chrome={chrome} canControl={props.canControl} connected={props.connected} />}</>;
});
