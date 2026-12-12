import type React from "react";
import { colors, radii } from "@/constants/theme";
import type { ButtonSize, ButtonVariant } from "./Button.types";

export const BUTTON_PALETTES: Record<
  ButtonVariant,
  { bg: string; fg: string; border: string; iconBg: string }
> = {
  primary: {
    bg: colors.ink,
    fg: colors.white,
    border: colors.ink,
    iconBg: "rgba(255,255,255,0.12)",
  },
  secondary: {
    bg: colors.mint,
    fg: colors.ink,
    border: "transparent",
    iconBg: "rgba(23,39,39,0.08)",
  },
  danger: {
    bg: colors.dangerSoft,
    fg: colors.danger,
    border: "transparent",
    iconBg: "rgba(186,70,82,0.12)",
  },
  ghost: {
    bg: colors.surface,
    fg: colors.ink,
    border: colors.border,
    iconBg: colors.surfaceAlt,
  },
  link: {
    bg: "transparent",
    fg: colors.primary,
    border: "transparent",
    iconBg: "transparent",
  },
};

export const BUTTON_SIZES: Record<ButtonSize, React.CSSProperties> = {
  sm: { minHeight: 40, padding: "8px 14px", fontSize: 13 },
  md: { minHeight: 50, padding: "10px 18px", fontSize: 14 },
  lg: { minHeight: 56, padding: "12px 20px", fontSize: 14 },
};

export const BUTTON_RADIUS = radii.control;
