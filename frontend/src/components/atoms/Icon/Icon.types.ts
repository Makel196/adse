import type React from "react";

export type IconName =
  | "home"
  | "film"
  | "piggy"
  | "trophy"
  | "compass"
  | "map-pin"
  | "utensils"
  | "heart"
  | "dice"
  | "calendar"
  | "music"
  | "note"
  | "gift"
  | "camera"
  | "star"
  | "check"
  | "plus"
  | "trash"
  | "edit"
  | "cloud"
  | "sync"
  | "user"
  | "flame"
  | "crown"
  | "moon"
  | "sun"
  | "coffee"
  | "ticket"
  | "clock"
  | "chevron-right"
  | "chevron-left"
  | "close"
  | "shuffle"
  | "share"
  | "copy"
  | "settings"
  | "spark"
  | "target"
  | "smile"
  | "bolt";

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  muted?: boolean;
  animate?: "none" | "once" | "loop";
  trigger?: string | number | boolean;
  style?: React.CSSProperties;
  className?: string;
}
