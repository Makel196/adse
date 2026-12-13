import type { WatchSource } from "@/utils/watchTogether";
import type { NativeSitePresentation, SitePlayback } from "@/services/nativeSiteWatchService";

/** Room commands stay in the parent; this chrome only presents explicit intents. */
export interface SharedPlayerChrome {
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  rate: number;
  quiet: boolean;
  ready: boolean;
  canSync: boolean;
  localPlaybackRequired: boolean;
  onTogglePlayback(): void;
  onSeek(seconds: number): void;
  onVolumeChange(volume: number): void;
  onSync(): void;
  onEnableLocalPlayback(): void;
  onCast?(): void;
  onRateChange(rate: number): void;
  onQuietChange(quiet: boolean): void;
}

export interface SharedPlayerHandle {
  play(): Promise<void>;
  pause(): void;
  seek(position: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
  setVolume(volume: number, userInitiated?: boolean): void;
  apply?(playback: SitePlayback): void;
}

export interface SharedVideoPlayerProps {
  source: WatchSource;
  sessionId?: string;
  scopeKey?: string;
  connected?: boolean;
  canControl?: boolean;
  chrome?: SharedPlayerChrome;
  onReady: () => void;
  onReadyChange?: (ready: boolean) => void;
  onPresentationChange?: (presentation: NativeSitePresentation | null) => void;
  onClosed?: (position: number, rate: number) => void;
  onPlayback: (playing: boolean, position: number, rate?: number) => void;
  onError: (message: string) => void;
  onAutoplayBlocked: () => void;
}
