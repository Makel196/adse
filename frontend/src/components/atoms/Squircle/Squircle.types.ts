import type React from "react";

export interface SquircleProps extends React.HTMLAttributes<HTMLElement> {
  radius?: number;
  background?: string;
  borderColor?: string;
  borderWidth?: number;
  clip?: boolean;
  as?: "div" | "button" | "span" | "a" | "details";
  href?: string;
  target?: React.HTMLAttributeAnchorTarget;
  rel?: string;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  download?: string | boolean;
  open?: boolean;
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
