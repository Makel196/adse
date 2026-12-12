import { colors } from "@/constants/theme";
import type { ProgressBarProps } from "./ProgressBar.types";

/**
 * Yumuşak dolgulu ilerleme çubuğu atomu.
 * Path: src/components/atoms/ProgressBar/ProgressBar.tsx
 */
export function ProgressBar({
  value,
  max,
  color = colors.primary,
  trackColor = colors.surfaceAlt,
  height = 10,
}: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

  return (
    <div
      style={{
        width: "100%",
        height,
        borderRadius: 999,
        background: trackColor,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${Math.round(ratio * 100)}%`,
          height: "100%",
          borderRadius: 999,
          background: color,
          transition: "width 320ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </div>
  );
}
