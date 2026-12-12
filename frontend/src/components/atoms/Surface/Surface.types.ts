import type React from "react";

export interface SurfaceProps {
  id?: string;
  children: React.ReactNode;
  background?: string;
  radius?: number;
  padding?: number | string;
  style?: React.CSSProperties;
  onClick?: React.MouseEventHandler<HTMLElement>;
}
