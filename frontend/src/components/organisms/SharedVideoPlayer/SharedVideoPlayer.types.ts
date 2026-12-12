import type { WatchSource } from "@/utils/watchTogether";
import type { SitePlayback } from "@/services/nativeSiteWatchService";

export interface SharedPlayerHandle {
  play(): Promise<void>;
  pause(): void;
  seek(position: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
  setVolume(volume: number): void;
  apply?(playback: SitePlayback): void;
}

export interface SharedVideoPlayerProps {
  source: WatchSource;
  sessionId?: string;
  scopeKey?: string;
  connected?: boolean;
  canControl?: boolean;
  onReady: () => void;
  onReadyChange?: (ready: boolean) => void;
  onClosed?: (position: number, rate: number) => void;
  onPlayback: (playing: boolean, position: number, rate?: number) => void;
  onError: (message: string) => void;
  onAutoplayBlocked: () => void;
}
