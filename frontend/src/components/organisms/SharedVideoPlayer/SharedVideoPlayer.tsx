import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import { Button } from "@/components/atoms/Button";
import { colors, radii } from "@/constants/theme";
import { loadYouTubeApi, youtubeEmbedUrl, youtubePlayerErrorMessage, type YouTubePlayer } from "@/services/youtubePlayer";
import type { SharedPlayerHandle, SharedVideoPlayerProps } from "./SharedVideoPlayer.types";
import { observePlayerCommand, playerCommand, type PlayerCommand } from "@/utils/playerCommandGate";
import { NativeSitePlayer } from "./NativeSitePlayer";
import { supportsPublicVideoPages } from "@/services/nativeSiteWatchService";
import { parseSiteWatchUrl } from "@/utils/watchTogether";
import { WatchPlayerChrome } from "./WatchPlayerChrome";
import { createWatchChromeVisibility } from "./WatchPlayerChrome.visibility";

const finite = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const now = () => performance.now();

type StandardProps = SharedVideoPlayerProps & { privacyEnhanced: boolean; retryYoutube: () => void };
const StandardSharedVideoPlayer = forwardRef<SharedPlayerHandle, StandardProps>(function StandardSharedVideoPlayer(props, ref) {
  const callbacks = useRef(props);
  callbacks.current = props;
  const video = useRef<HTMLVideoElement | null>(null);
  const fullscreenRoot = useRef<HTMLDivElement | null>(null);
  const iframe = useRef<HTMLIFrameElement | null>(null);
  const youtube = useRef<YouTubePlayer | null>(null);
  const ready = useRef(false);
  const command = useRef<PlayerCommand | null>(null);
  const commandRate = useRef<number | null>(null);
  const sample = useRef<{ position: number; at: number; playing: boolean; rate: number } | null>(null);
  const pendingSeek = useRef<number | null>(null);
  const localVolume = useRef(1);
  const [loading, setLoading] = useState(true);
  const [restricted, setRestricted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [tvMessage, setTvMessage] = useState("");
  const [chromeVisible, setChromeVisible] = useState(true);
  const chromeVisibility = useRef<ReturnType<typeof createWatchChromeVisibility> | null>(null);
  const blankGesture = useRef<{ id: number; x: number; y: number; at: number; moved: boolean } | null>(null);
  const consumeBlankClick = useRef(false);
  const { source } = props;
  const canControl = props.canControl !== false;
  const sourceKey = `${source.kind}:${source.url}:${source.videoId ?? ""}:${canControl ? "host" : "viewer"}`;
  const activeSource = useRef({ key: sourceKey, alive: true });
  if (activeSource.current.key !== sourceKey) activeSource.current = { key: sourceKey, alive: true };
  const active = () => activeSource.current.alive && activeSource.current.key === sourceKey;

  useEffect(() => {
    setTvMessage("");
    const remote = video.current?.remote;
    if (!remote || typeof remote.prompt !== "function") return;
    const status = () => {
      if (!active()) return;
      setTvMessage(remote.state === "connected" ? "Video TV’de oynatılıyor." : remote.state === "connecting" ? "TV’ye bağlanılıyor…" : "");
      if (remote.state === "connected") callbacks.current.chrome?.onSync();
    };
    for (const event of ["connecting", "connect", "disconnect"]) remote.addEventListener(event, status);
    return () => {
      for (const event of ["connecting", "connect", "disconnect"]) remote.removeEventListener(event, status);
    };
  }, [sourceKey]);

  async function sendVideoToTv() {
    const media = video.current;
    if (!media || !ready.current || !active() || props.connected === false) return;
    setTvMessage("");
    try {
      await media.remote.prompt();
    } catch (reason) {
      if (media !== video.current || !active() || reason instanceof DOMException && reason.name === "NotAllowedError") return;
      setTvMessage("Bu video için TV bulunamadı. Aynı Wi-Fi ağına bağlanıp yeniden dene.");
    }
  }

  const position = () => {
    try { return finite(youtube.current?.getCurrentTime() ?? video.current?.currentTime ?? 0); }
    catch { return 0; }
  };
  const duration = () => {
    try { return finite(youtube.current?.getDuration() ?? video.current?.duration ?? 0); }
    catch { return 0; }
  };
  const playing = () => {
    try {
      if (youtube.current) return [1, 3].includes(youtube.current.getPlayerState());
      return !!video.current && !video.current.paused && !video.current.ended;
    } catch { return false; }
  };
  const playbackRate = () => {
    try {
      const value = youtube.current?.getPlaybackRate() ?? video.current?.playbackRate ?? 1;
      return Number.isFinite(value) && value >= 0.25 && value <= 2 ? value : 1;
    } catch { return 1; }
  };
  const settled = () => {
    try {
      if (youtube.current) return [0, 1, 2].includes(youtube.current.getPlayerState());
      return !!video.current && !video.current.seeking && (video.current.paused || video.current.readyState >= 3);
    } catch { return false; }
  };
  const reportError = (message: string) => {
    if (!active()) return;
    ready.current = false;
    setLoading(false);
    setError(message);
    callbacks.current.onError(message);
  };
  const acknowledge = (isPlaying: boolean, current: number, sampled: boolean) => {
    const result = observePlayerCommand(command.current, { playing: isPlaying, position: current, at: now(), settled: settled(), sampled });
    command.current = result.command;
    if (!result.command) commandRate.current = null;
    if (result.pauseAgain) {
      youtube.current?.pauseVideo();
      video.current?.pause();
    }
    return result.suppress;
  };

  const issueCommand = (isPlaying: boolean, nextPosition: number, rate = playbackRate()) => {
    command.current = playerCommand(isPlaying, nextPosition, now());
    commandRate.current = rate;
  };
  const emitPlayback = (isPlaying: boolean) => {
    if (!active() || !ready.current) return;
    const current = position();
    sample.current = { position: current, at: now(), playing: isPlaying, rate: playbackRate() };
    if (acknowledge(isPlaying, current, false)) return;
    callbacks.current.onPlayback(isPlaying, current, playbackRate());
  };

  useImperativeHandle(ref, () => ({
    async play() {
      if (!ready.current) throw new Error("Video henüz hazır değil.");
      if (!command.current && playing()) return;
      if (command.current?.playing !== true) issueCommand(true, command.current?.position ?? position());
      if (youtube.current) {
        youtube.current.playVideo();
        return;
      }
      try { await video.current?.play(); }
      catch (cause) {
        command.current = null;
        if (!active()) throw cause;
        if (cause instanceof DOMException && cause.name === "NotAllowedError") callbacks.current.onAutoplayBlocked();
        else reportError("Video oynatılamadı. Bağlantıyı kontrol edip yeniden deneyin.");
        throw cause;
      }
    },
    pause() {
      if (!command.current && !playing()) return;
      if (command.current?.playing !== false) issueCommand(false, command.current?.position ?? position());
      if (ready.current) youtube.current?.pauseVideo();
      video.current?.pause();
    },
    seek(nextPosition) {
      const total = duration();
      const next = Math.min(finite(nextPosition), total || finite(nextPosition));
      const continuePlaying = command.current?.playing ?? playing();
      issueCommand(continuePlaying, next);
      sample.current = null;
      if (youtube.current && ready.current) {
        youtube.current.seekTo(next, true);
        // Seeking a cued iframe may start it asynchronously. Retain the paused intent.
        if (!continuePlaying) youtube.current.pauseVideo();
      }
      else if (video.current && video.current.readyState >= 1) video.current.currentTime = next;
      else pendingSeek.current = next;
    },
    apply(next) {
      if (!ready.current || !Number.isFinite(next.position) || next.position < 0 ||
          !Number.isFinite(next.rate) || next.rate < 0.25 || next.rate > 2) return;
      const nextPosition = Math.min(next.position, duration() || next.position);
      const seekRequired = Math.abs(position() - nextPosition) > 1.5;
      const rateRequired = Math.abs(playbackRate() - next.rate) > 0.001;
      const pendingConflict = command.current && (command.current.playing !== next.playing ||
        Math.abs(command.current.position - nextPosition) > 1.5 || commandRate.current !== next.rate);
      if (!seekRequired && !rateRequired && playing() === next.playing && !pendingConflict) return;
      issueCommand(next.playing, nextPosition, next.rate);
      sample.current = null;
      try {
        if (rateRequired) {
          if (youtube.current) youtube.current.setPlaybackRate(next.rate);
          else if (video.current) video.current.playbackRate = next.rate;
        }
        if (seekRequired) {
          if (youtube.current) youtube.current.seekTo(nextPosition, true);
          else if (video.current) video.current.currentTime = nextPosition;
        }
        if (!next.playing) {
          youtube.current?.pauseVideo();
          video.current?.pause();
        } else if (!playing()) {
          if (youtube.current) youtube.current.playVideo();
          else if (video.current) void video.current.play().catch((cause: unknown) => {
            if (!active()) return;
            command.current = null;
            if (cause instanceof DOMException && cause.name === "NotAllowedError") callbacks.current.onAutoplayBlocked();
            else reportError("Video oynatılamadı. Bağlantıyı kontrol edip yeniden deneyin.");
          });
        }
      } catch {
        command.current = null;
        reportError("Oynatıcı eşitlenemedi. Videoyu yeniden açmayı deneyin.");
      }
    },
    getCurrentTime: position,
    getDuration: duration,
    isPlaying: playing,
    setVolume(volume) {
      localVolume.current = Math.min(1, finite(volume));
      if (video.current) video.current.volume = localVolume.current;
      if (ready.current) youtube.current?.setVolume(localVolume.current * 100);
    },
  }));

  useLayoutEffect(() => {
    let alive = true;
    activeSource.current = { key: sourceKey, alive: true };
    ready.current = false;
    setLoading(true);
    setError(null);
    sample.current = null;
    command.current = null;
    commandRate.current = null;
    pendingSeek.current = null;
    if (source.kind !== "youtube") return () => {
      if (activeSource.current.key === sourceKey) activeSource.current.alive = false;
      ready.current = false;
    };
    let player: YouTubePlayer | null = null;
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    // Cap total wait time even when the API script itself stalls.
    readyTimer = setTimeout(() => {
      if (alive && !ready.current) reportError("YouTube yanıt vermedi. Odadan ayrılmadan oynatıcıyı yeniden yükleyebilirsin.");
    }, 18000);
    void loadYouTubeApi().then((api) => {
      if (!alive || !active() || !iframe.current) return;
      player = new api.Player(iframe.current, {
        events: {
          onReady: () => {
            if (!alive || !active()) return;
            clearTimeout(readyTimer);
            ready.current = true;
            setLoading(false);
            setError(null);
            player?.setVolume(localVolume.current * 100);
            if (pendingSeek.current !== null) {
              player?.seekTo(pendingSeek.current, true);
              pendingSeek.current = null;
            }
            callbacks.current.onReady();
          },
          onStateChange: ({ data }) => {
            if (!alive || !active() || !ready.current) return;
            if (data === 1) emitPlayback(true);
            else if (data === 0 || data === 2) emitPlayback(false);
          },
          onPlaybackRateChange: () => {
            if (alive && active() && ready.current) emitPlayback(playing());
          },
          onError: ({ data }) => {
            clearTimeout(readyTimer);
            if (!alive || !active()) return;
            setRestricted([2, 100, 101, 150, 153].includes(data));
            reportError(youtubePlayerErrorMessage(data));
          },
          onAutoplayBlocked: () => {
            if (!alive || !active()) return;
            callbacks.current.onAutoplayBlocked();
          },
        },
      });
      youtube.current = player;
    }).catch(() => {
      clearTimeout(readyTimer);
      if (alive) reportError("YouTube yüklenemedi. Bağlantını kontrol edip yeniden dene.");
    });
    return () => {
      alive = false;
      if (activeSource.current.key === sourceKey) activeSource.current.alive = false;
      clearTimeout(readyTimer);
      ready.current = false;
      youtube.current = null;
      try { player?.destroy(); } catch { /* A removed iframe is already stopped. */ }
    };
  }, [sourceKey, source.kind]);

  // Some Android WebViews ignore playVideo without sending onAutoplayBlocked.
  // Give the viewer a local way to unlock playback while keeping the host in charge.
  useEffect(() => {
    if (source.kind !== "youtube" || loading || error || canControl || !props.chrome?.playing ||
        props.connected === false || props.chrome.localPlaybackRequired) return;
    const timer = window.setTimeout(() => {
      if (active() && ready.current && !playing() && document.visibilityState === "visible")
        callbacks.current.onAutoplayBlocked();
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [sourceKey, source.kind, loading, error, canControl, props.connected, props.chrome?.playing, props.chrome?.localPlaybackRequired]);

  useEffect(() => {
    // YouTube can seek while paused without emitting a new play/pause event.
    const timer = window.setInterval(() => {
      if (!active() || !ready.current || document.visibilityState !== "visible") return;
      const current = position();
      const isPlaying = playing();
      const at = now();
      const previous = sample.current;
      sample.current = { position: current, at, playing: isPlaying, rate: playbackRate() };
      if (acknowledge(isPlaying, current, true) || !previous || source.kind !== "youtube") return;
      const predicted = previous.position + (previous.playing ? (at - previous.at) / 1000 * previous.rate : 0);
      if (Math.abs(current - predicted) > 1.75) emitPlayback(isPlaying);
    }, 500);
    return () => window.clearInterval(timer);
  }, [sourceKey, source.kind]);

  useEffect(() => {
    const element = video.current;
    return () => {
      if (!element) return;
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [sourceKey]);

  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === fullscreenRoot.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  const youtubeScreen = fullscreen && source.kind === "youtube";
  useEffect(() => {
    // The official iframe must stay unobstructed. Bring recovery actions back
    // into view without replacing the player or sending a room command.
    if (!youtubeScreen || (!error && !props.chrome?.localPlaybackRequired)) return;
    if (document.fullscreenElement === fullscreenRoot.current)
      void document.exitFullscreen().catch(() => setFullscreenError("Geri tuşuyla tam ekrandan çıkabilirsin."));
  }, [youtubeScreen, error, props.chrome?.localPlaybackRequired]);

  useEffect(() => {
    const visibility = createWatchChromeVisibility({
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: timer => window.clearTimeout(timer),
      onChange: setChromeVisible,
    });
    chromeVisibility.current = visibility;
    const pointerFinished = () => {
      blankGesture.current = null;
      visibility.release("blank", false);
      visibility.release("pointer");
    };
    window.addEventListener("pointerup", pointerFinished);
    window.addEventListener("pointercancel", pointerFinished);
    window.addEventListener("blur", pointerFinished);
    return () => {
      window.removeEventListener("pointerup", pointerFinished);
      window.removeEventListener("pointercancel", pointerFinished);
      window.removeEventListener("blur", pointerFinished);
      visibility.dispose(); if (chromeVisibility.current === visibility) chromeVisibility.current = null;
      blankGesture.current = null;
    };
  }, [sourceKey]);
  useEffect(() => {
    const interactive = Boolean(source.kind === "video" && props.chrome?.ready &&
      !props.chrome.localPlaybackRequired && !loading && !error);
    const autoHide = interactive && Boolean(props.chrome?.playing);
    chromeVisibility.current?.update(autoHide, interactive && (fullscreen || autoHide));
  }, [sourceKey, source.kind, fullscreen, props.chrome?.playing, props.chrome?.ready, props.chrome?.localPlaybackRequired, loading, error]);

  function toggleFullscreen() {
    setFullscreenError(null);
    try {
      // Keep this call in the real click: fullscreen is local and never changes playback.
      const action = document.fullscreenElement === fullscreenRoot.current
        ? document.exitFullscreen()
        : fullscreenRoot.current?.requestFullscreen({ navigationUI: "hide" });
      if (!action) { setFullscreenError("Bu telefonda tam ekran açılamadı."); return; }
      void action.catch(() => setFullscreenError("Tam ekran açılamadı. Yeniden deneyebilirsin."));
    } catch { setFullscreenError("Bu telefonda tam ekran açılamadı."); }
  }

  let embed: string | null = null;
  if (source.kind === "youtube") {
    try { embed = youtubeEmbedUrl(source.videoId ?? "", window.location.origin, canControl, props.privacyEnhanced); }
    catch { /* The shared source parser normally rejects this before rendering. */ }
  }
  const canCastMedia = source.kind === "video" && typeof video.current?.remote?.prompt === "function";
  const chrome = props.chrome && { ...props.chrome, onCast: canCastMedia ? sendVideoToTv : undefined };
  const modern = Boolean(chrome) && source.kind === "video";
  const directChrome = modern;
  const fillPlayer = fullscreen && (modern || source.kind === "youtube");
  const blankTarget = (target: EventTarget | null) => {
    const element = target as Element | null;
    return Boolean(element && typeof element.closest === "function" &&
      !element.closest('button,input,select,textarea,a[href],iframe,[role="button"],[role="slider"],[role="menu"],[role="menuitemradio"],[role="dialog"],[contenteditable="true"],[data-player-menu]'));
  };
  return <div ref={fullscreenRoot} data-adse-player={modern ? source.kind : undefined}
    onPointerMoveCapture={event => {
      const gesture = blankGesture.current;
      if (gesture && (event.pointerId !== gesture.id || Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8)) gesture.moved = true;
      // Finger movement during a drag never reopens a deliberately hidden player.
      if (event.pointerType === "mouse" && event.buttons === 0) chromeVisibility.current?.reveal();
    }}
    onPointerDownCapture={event => {
      consumeBlankClick.current = false;
      const visibility = chromeVisibility.current;
      if (event.isPrimary === false || event.button !== 0) { if (blankGesture.current) blankGesture.current.moved = true; return; }
      if (modern && blankTarget(event.target) && visibility?.canToggle()) {
        blankGesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: now(), moved: false };
        visibility.hold("blank", false);
        if (!visibility.isVisible()) { event.preventDefault(); event.stopPropagation(); }
      } else visibility?.hold("pointer");
    }}
    onPointerUpCapture={event => {
      const gesture = blankGesture.current;
      blankGesture.current = null;
      const visibility = chromeVisibility.current;
      visibility?.release("blank", false);
      if (gesture && gesture.id === event.pointerId && !gesture.moved && now() - gesture.at <= 600 &&
          Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) <= 8 && blankTarget(event.target) && visibility?.toggle()) {
        consumeBlankClick.current = true;
        event.preventDefault(); event.stopPropagation();
      }
      visibility?.release("pointer");
    }}
    onPointerCancel={() => { blankGesture.current = null; chromeVisibility.current?.release("blank", false); chromeVisibility.current?.release("pointer"); }}
    onClickCapture={event => {
      if (consumeBlankClick.current && event.detail > 0) { consumeBlankClick.current = false; event.preventDefault(); event.stopPropagation(); }
    }}
    onFocusCapture={event => { if ((event.target as Element).matches(":focus-visible")) chromeVisibility.current?.hold("focus"); }}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) chromeVisibility.current?.release("focus"); }}
    onKeyDown={() => chromeVisibility.current?.reveal()}
    style={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", justifyContent: fullscreen ? "center" : undefined, gap: youtubeScreen ? 0 : 8, flexShrink: 0, height: fullscreen ? "100%" : undefined, background: fullscreen ? "#000" : undefined, overflowY: youtubeScreen ? "hidden" : fullscreen ? "auto" : undefined }}>
    <Squircle radius={fullscreen ? 0 : radii.media} background={youtubeScreen ? "#000" : "#101014"} clip={!fullscreen} style={{ width: "100%", minWidth: 200, minHeight: fillPlayer ? source.kind === "youtube" ? 200 : 0 : directChrome ? 280 : 200, maxHeight: fullscreen && !fillPlayer ? "calc(100dvh - 110px)" : undefined, aspectRatio: fillPlayer ? undefined : "16 / 9", position: "relative", flexShrink: fillPlayer ? 1 : 0, flexGrow: fillPlayer ? 1 : undefined, overflow: "hidden" }}>
      {source.kind === "youtube" ? embed ? <iframe
        key={sourceKey}
        ref={iframe}
        src={embed}
        title="Birlikte izlediğimiz YouTube videosu"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", minHeight: 200, border: 0 }}
      /> : <p role="alert" style={{ padding: 16, color: "#fff" }}>Geçerli bir YouTube videosu seçin.</p> : <video
        key={sourceKey}
        ref={video}
        src={source.url}
        controls={canControl && !modern}
        disablePictureInPicture
        playsInline
        preload="metadata"
        aria-label="Birlikte izlediğimiz video"
        onLoadedMetadata={() => {
          if (!active()) return;
          ready.current = true;
          setLoading(false);
          if (video.current) video.current.volume = localVolume.current;
          if (pendingSeek.current !== null && video.current) {
            video.current.currentTime = pendingSeek.current;
            pendingSeek.current = null;
          }
          callbacks.current.onReady();
        }}
        onPlaying={() => { if (video.current && !video.current.paused) emitPlayback(true); }}
        onPause={() => { if (ready.current && video.current?.paused) emitPlayback(false); }}
        onEnded={() => emitPlayback(false)}
        onSeeked={() => { if (ready.current) emitPlayback(playing()); }}
        onRateChange={() => { if (ready.current) emitPlayback(playing()); }}
        onError={() => reportError("Bu video bağlantısı açılamadı. Doğrudan oynatılabilir bir video seçin veya bağlantıyı dışarıda açın.")}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", minHeight: 200, objectFit: "contain", background: "#101014" }}
      />}
      {directChrome && chrome && <WatchPlayerChrome key={sourceKey} chrome={chrome} canControl={canControl} connected={props.connected} fullscreen={fullscreen} onFullscreen={toggleFullscreen} visible={chromeVisible} onMenuOpenChange={open => open ? chromeVisibility.current?.hold("menu") : chromeVisibility.current?.release("menu")} overlay />}
    </Squircle>
    {!youtubeScreen && <>
      {tvMessage && <p role="status" style={{ margin: 0, color: fullscreen ? "#fff" : colors.textSecondary, fontSize: 12 }}>{tvMessage}</p>}
      {source.kind === "youtube" && chrome?.localPlaybackRequired && !error && <Button fullWidth disabled={props.connected === false} onClick={chrome.onEnableLocalPlayback}>Bu telefonda izlemeyi etkinleştir</Button>}
      {!modern && (!canControl || source.kind === "youtube") && <>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: fullscreen ? "#fff" : colors.textSecondary }}>
          {!canControl && "Oynatmayı odanın yöneticisi kontrol ediyor. "}
          {source.kind === "youtube" ? "Tam ekrandan çıkmak için telefonun geri tuşunu kullan." : "Ses seviyesi ve tam ekran sana özel."}
        </p>
        <Button fullWidth variant="secondary" disabled={source.kind === "youtube" && Boolean(error || chrome?.localPlaybackRequired)}
          onClick={toggleFullscreen}>{fullscreen ? "Tam ekrandan çık" : "Bu telefonda tam ekran"}</Button>
      </>}
      {fullscreenError && <p role="status" style={{ margin: 0, fontSize: 12, color: colors.textSecondary }}>{fullscreenError}</p>}
      {loading && !error && <p role="status" style={{ margin: 0, fontSize: 12, color: fullscreen ? "#fff" : colors.textSecondary }}>{source.kind === "youtube" ? "YouTube oynatıcısı yükleniyor…" : "Video hazırlanıyor…"}</p>}
      {error && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: fullscreen ? "#ffb4c6" : colors.danger }}>{error}</p>}
      {source.kind === "youtube" && !restricted && !fullscreen && <Button fullWidth size="sm" icon="sync"
        variant={error ? "secondary" : "link"} onClick={props.retryYoutube}>YouTube’u yeniden yükle</Button>}
    </>}
  </div>;
});

export const SharedVideoPlayer = forwardRef<SharedPlayerHandle, SharedVideoPlayerProps>(function SharedVideoPlayer(props, ref) {
  const [attempt, setAttempt] = useState(0);
  const nativeMedia = props.source.kind === "video" && typeof navigator !== "undefined" &&
    supportsPublicVideoPages(navigator.userAgent) && parseSiteWatchUrl(props.source.url) !== null;
  if (props.source.kind === "site" || nativeMedia) return <NativeSitePlayer {...props} ref={ref} />;
  return <StandardSharedVideoPlayer key={attempt} {...props} ref={ref} privacyEnhanced={attempt % 2 === 1}
    retryYoutube={() => {
      props.onReadyChange?.(false);
      setAttempt(value => value + 1);
    }} />;
});
