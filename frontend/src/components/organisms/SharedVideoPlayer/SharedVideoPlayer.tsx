import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { loadYouTubeApi, youtubeEmbedUrl, youtubePlayerErrorMessage, type YouTubePlayer } from "@/services/youtubePlayer";
import type { SharedPlayerHandle, SharedVideoPlayerProps } from "./SharedVideoPlayer.types";
import { observePlayerCommand, playerCommand, type PlayerCommand } from "@/utils/playerCommandGate";
import { NativeSitePlayer } from "./NativeSitePlayer";

const finite = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const now = () => performance.now();

const StandardSharedVideoPlayer = forwardRef<SharedPlayerHandle, SharedVideoPlayerProps>(function StandardSharedVideoPlayer(props, ref) {
  const callbacks = useRef(props);
  callbacks.current = props;
  const video = useRef<HTMLVideoElement | null>(null);
  const iframe = useRef<HTMLIFrameElement | null>(null);
  const youtube = useRef<YouTubePlayer | null>(null);
  const ready = useRef(false);
  const command = useRef<PlayerCommand | null>(null);
  const sample = useRef<{ position: number; at: number; playing: boolean } | null>(null);
  const pendingSeek = useRef<number | null>(null);
  const localVolume = useRef(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { source } = props;
  const sourceKey = `${source.kind}:${source.url}:${source.videoId ?? ""}`;
  const activeSource = useRef({ key: sourceKey, alive: true });
  if (activeSource.current.key !== sourceKey) activeSource.current = { key: sourceKey, alive: true };
  const active = () => activeSource.current.alive && activeSource.current.key === sourceKey;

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
    if (result.pauseAgain) {
      youtube.current?.pauseVideo();
      video.current?.pause();
    }
    return result.suppress;
  };
  const emitPlayback = (isPlaying: boolean) => {
    if (!active() || !ready.current) return;
    const current = position();
    sample.current = { position: current, at: now(), playing: isPlaying };
    if (acknowledge(isPlaying, current, false)) return;
    callbacks.current.onPlayback(isPlaying, current);
  };

  useImperativeHandle(ref, () => ({
    async play() {
      if (!ready.current) throw new Error("Video henüz hazır değil.");
      if (!command.current && playing()) return;
      if (command.current?.playing !== true) command.current = playerCommand(true, command.current?.position ?? position(), now());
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
      if (command.current?.playing !== false) command.current = playerCommand(false, command.current?.position ?? position(), now());
      if (ready.current) youtube.current?.pauseVideo();
      video.current?.pause();
    },
    seek(nextPosition) {
      const total = duration();
      const next = Math.min(finite(nextPosition), total || finite(nextPosition));
      const continuePlaying = command.current?.playing ?? playing();
      command.current = playerCommand(continuePlaying, next, now());
      sample.current = null;
      if (youtube.current && ready.current) {
        youtube.current.seekTo(next, true);
        // Seeking a cued iframe may start it asynchronously. Retain the paused intent.
        if (!continuePlaying) youtube.current.pauseVideo();
      }
      else if (video.current && video.current.readyState >= 1) video.current.currentTime = next;
      else pendingSeek.current = next;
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
    pendingSeek.current = null;
    if (source.kind !== "youtube") return () => {
      if (activeSource.current.key === sourceKey) activeSource.current.alive = false;
      ready.current = false;
    };
    let player: YouTubePlayer | null = null;
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    void loadYouTubeApi().then((api) => {
      if (!alive || !active() || !iframe.current) return;
      readyTimer = setTimeout(() => {
        if (alive) reportError("Video yüklenemedi. Bağlantını kontrol edip yeniden dene.");
      }, 18000);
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
          onError: ({ data }) => {
            clearTimeout(readyTimer);
            if (alive && active()) reportError(youtubePlayerErrorMessage(data));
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

  useEffect(() => {
    // YouTube can seek while paused without emitting a new play/pause event.
    const timer = window.setInterval(() => {
      if (!active() || !ready.current || document.visibilityState !== "visible") return;
      const current = position();
      const isPlaying = playing();
      const at = now();
      const previous = sample.current;
      sample.current = { position: current, at, playing: isPlaying };
      if (acknowledge(isPlaying, current, true) || !previous || source.kind !== "youtube") return;
      const predicted = previous.position + (previous.playing ? (at - previous.at) / 1000 : 0);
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
  }, [source.kind, source.url]);

  let embed: string | null = null;
  if (source.kind === "youtube") {
    try { embed = youtubeEmbedUrl(source.videoId ?? "", window.location.origin); }
    catch { /* The shared source parser normally rejects this before rendering. */ }
  }
  return <div style={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 8, flexShrink: 0 }}>
    <Squircle radius={radii.media} background="#101014" clip style={{ width: "100%", minWidth: 200, minHeight: 200, aspectRatio: "16 / 9", position: "relative", flexShrink: 0, overflow: "hidden" }}>
      {source.kind === "youtube" ? embed ? <iframe
        key={source.url}
        ref={iframe}
        src={embed}
        title="Birlikte izlediğimiz YouTube videosu"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", minHeight: 200, border: 0 }}
      /> : <p role="alert" style={{ padding: 16, color: "#fff" }}>Geçerli bir YouTube videosu seçin.</p> : <video
        key={source.url}
        ref={video}
        src={source.url}
        controls
        controlsList="noremoteplayback"
        disableRemotePlayback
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
        onError={() => reportError("Bu video bağlantısı açılamadı. Doğrudan oynatılabilir bir video seçin veya bağlantıyı dışarıda açın.")}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", minHeight: 200, objectFit: "contain", background: "#101014" }}
      />}
    </Squircle>
    {loading && !error && <p role="status" style={{ margin: 0, fontSize: 12, color: colors.textSecondary }}>Video hazırlanıyor…</p>}
    {error && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.danger }}>{error}</p>}
  </div>;
});

export const SharedVideoPlayer = forwardRef<SharedPlayerHandle, SharedVideoPlayerProps>(function SharedVideoPlayer(props, ref) {
  return props.source.kind === "site" ? <NativeSitePlayer {...props} ref={ref} /> : <StandardSharedVideoPlayer {...props} ref={ref} />;
});
