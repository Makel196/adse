import { renderSoftIcon } from "./iconRegistry";
import type { IconProps } from "./Icon.types";

/**
 * Yumuşak, kontursuz, yuvarlak ve renk dolu ikon atomu.
 * Path: src/components/atoms/Icon/Icon.tsx
 */
export function Icon({
  name,
  size = 22,
  color,
  muted = false,
  style,
  className,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{
        display: "inline-block",
        flexShrink: 0,
        opacity: muted ? 0.55 : 1,
        ...style,
      }}
    >
      {renderSoftIcon(name, color)}
    </svg>
  );
}
