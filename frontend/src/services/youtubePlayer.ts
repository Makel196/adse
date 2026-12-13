export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(position: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  setVolume(volume: number): void;
  destroy(): void;
}

export interface YouTubeApi {
  Player: new (element: HTMLIFrameElement, options: {
    events: {
      onReady: () => void;
      onStateChange: (event: { data: number }) => void;
      onPlaybackRateChange: (event: { data: number }) => void;
      onError: (event: { data: number }) => void;
      onAutoplayBlocked: () => void;
    };
  }) => YouTubePlayer;
}

type YouTubeWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let loading: Promise<YouTubeApi> | null = null;
const API_URL = "https://www.youtube.com/iframe_api";

/** Load once on demand; failures release the loader so a later room can retry. */
export function loadYouTubeApi(options: { timeoutMs?: number } = {}): Promise<YouTubeApi> {
  if (typeof window === "undefined" || typeof document === "undefined")
    return Promise.reject(new Error("YouTube bu ortamda açılamıyor."));
  const host = window as YouTubeWindow;
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (loading) return loading;

  const pending = new Promise<YouTubeApi>((resolve, reject) => {
    const previous = host.onYouTubeIframeAPIReady;
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${API_URL}"]`);
    const script = existing ?? document.createElement("script");
    let settled = false;
    let timeout: ReturnType<typeof setTimeout>;
    const cleanup = () => {
      clearTimeout(timeout);
      script.removeEventListener("error", failed);
      script.removeEventListener("load", loaded);
      if (host.onYouTubeIframeAPIReady === ready) host.onYouTubeIframeAPIReady = previous;
    };
    const finish = () => {
      if (settled || !host.YT?.Player) return;
      settled = true;
      cleanup();
      resolve(host.YT);
    };
    const failed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!existing) script.remove();
      reject(new Error("YouTube yüklenemedi. Bağlantını kontrol edip yeniden dene."));
    };
    const loaded = () => finish();
    const ready = () => {
      try { previous?.(); } catch { /* Another callback cannot block this player. */ }
      finish();
    };
    host.onYouTubeIframeAPIReady = ready;
    script.addEventListener("error", failed);
    script.addEventListener("load", loaded);
    timeout = setTimeout(failed, options.timeoutMs ?? 18000);
    if (!existing) {
      script.src = API_URL;
      script.async = true;
      script.id = "adse-youtube-iframe-api";
      document.head.appendChild(script);
    }
  });
  loading = pending;
  const release = () => { if (loading === pending) loading = null; };
  void pending.then(release, release);
  return pending;
}

export function youtubeEmbedUrl(videoId: string, pageOrigin: string, canControl = true, privacyEnhanced = false): string {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("Geçerli bir YouTube videosu seç.");
  const origin = new URL(pageOrigin);
  if ((origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) || origin.username || origin.password)
    throw new Error("YouTube için güvenli bir uygulama adresi gerekiyor.");
  const embed = new URL("/embed/" + videoId, privacyEnhanced ? "https://www.youtube-nocookie.com" : "https://www.youtube.com");
  embed.search = new URLSearchParams({ enablejsapi: "1", origin: origin.origin, playsinline: "1", fs: "1", autoplay: "0", controls: canControl ? "1" : "0", disablekb: canControl ? "0" : "1" }).toString();
  return embed.href;
}

export function youtubePlayerErrorMessage(code: number): string {
  if (code === 5) return "YouTube bu videonun görüntüsünü yükleyemedi. Oynatıcıyı yeniden yükle.";
  if (code === 100) return "Bu YouTube videosu bulunamadı veya özel. Başka bir video seçin.";
  if (code === 101 || code === 150) return "Bu video uygulama içinde izlenemiyor. YouTube'da açabilir veya başka bir video seçebilirsiniz.";
  if (code === 153) return "YouTube bu oynatıcıyı doğrulayamadı. Güncel ADSE sürümünü açıp yeniden deneyin.";
  if (code === 2) return "YouTube bağlantısı geçersiz. Başka bir video bağlantısı deneyin.";
  return "Video bu oynatıcıda açılamadı. Başka bir video seçin veya bağlantıyı dışarıda açın.";
}
