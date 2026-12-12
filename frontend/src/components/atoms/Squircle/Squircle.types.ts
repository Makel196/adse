import type React from "react";

export interface SquircleProps {
  radius?: number;
  background?: string;
  borderColor?: string;
  borderWidth?: number;
  clip?: boolean;
  as?: "div" | "button";
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
  "aria-pressed"?: boolean;
  "aria-selected"?: boolean;
  role?: string;
  children?: React.ReactNode;
}
