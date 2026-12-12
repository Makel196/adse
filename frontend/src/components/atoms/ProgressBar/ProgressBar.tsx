import { colors } from "@/constants/theme";
import { Squircle } from "@/components/atoms/Squircle";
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
    <Squircle
      radius={height / 2}
      background={trackColor}
      clip
      style={{
        width: "100%",
        height,
        overflow: "hidden",
      }}
    >
      <Squircle
        radius={height / 2}
        background={color}
        style={{
          width: `${Math.round(ratio * 100)}%`,
          height: "100%",
          transition: "width 320ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </Squircle>
  );
}
