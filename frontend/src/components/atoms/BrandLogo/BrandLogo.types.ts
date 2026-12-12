import type { CSSProperties } from "react";

export interface BrandLogoProps {
  size?: number;
  animated?: boolean;
  mode?: "static" | "intro" | "pulse";
  className?: string;
  style?: CSSProperties;
}
