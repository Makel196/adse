import type { CSSProperties } from "react";

export interface BrandLogoProps {
  size?: number;
  animated?: boolean;
  mode?: "static" | "intro" | "pulse" | "affection" | "welcome" | "updating" | "syncing";
  interactive?: boolean;
  className?: string;
  style?: CSSProperties;
}
