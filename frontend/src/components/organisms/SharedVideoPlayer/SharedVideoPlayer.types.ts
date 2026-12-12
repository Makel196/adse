import type { WatchSource } from "@/utils/watchTogether";

export interface SharedPlayerHandle {
  play(): Promise<void>;
  pause(): void;
  seek(position: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
  setVolume(volume: number): void;
}

export interface SharedVideoPlayerProps {
  source: WatchSource;
  onReady: () => void;
  onPlayback: (playing: boolean, position: number) => void;
  onError: (message: string) => void;
  onAutoplayBlocked: () => void;
}
