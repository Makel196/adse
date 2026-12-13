import type React from "react";

export const ICON_NAMES = [
  "home", "film", "piggy", "trophy", "steps", "compass", "map-pin", "utensils", "heart",
  "dice", "calendar", "music", "note", "gift", "camera", "star", "check", "plus",
  "trash", "edit", "cloud", "sync", "user", "flame", "crown", "moon", "sun", "coffee",
  "ticket", "clock", "chevron-right", "chevron-left", "close", "shuffle", "share", "bell",
  "copy", "settings", "spark", "target", "smile", "bolt", "mic", "phone", "play-video", "pause-video",
] as const;
export type IconName = (typeof ICON_NAMES)[number];

export type IconAnimation = "auto" | "none" | "once" | "loop";

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  muted?: boolean;
  animate?: IconAnimation;
  trigger?: string | number | boolean;
  style?: React.CSSProperties;
  className?: string;
}
