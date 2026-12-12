import { useEffect, useRef, useState } from "react";
import { renderSoftIcon } from "./iconRegistry";
import type { IconProps } from "./Icon.types";

/**
 * Yumuşak, kontursuz, yuvarlak, renk dolu ve parçalarına ayrılmış animasyonlu ikon atomu.
 * Path: src/components/atoms/Icon/Icon.tsx
 */
export function Icon({
  name,
  size = 22,
  color,
  muted = false,
  animate = "none",
  trigger,
  style,
  className,
}: IconProps) {
  const [playCount, setPlayCount] = useState(() => (animate === "once" ? 1 : 0));
  const prevTriggerRef = useRef(trigger);

  useEffect(() => {
    if (trigger !== undefined && trigger !== prevTriggerRef.current) {
      prevTriggerRef.current = trigger;
      setPlayCount((c) => c + 1);
    }
  }, [trigger]);

  const animClass =
    animate === "loop"
      ? "adse-icon adse-icon-loop"
      : playCount > 0
        ? "adse-icon adse-icon-play"
        : "adse-icon";

  const combinedClass = className ? `${animClass} ${className}` : animClass;

  return (
    <span
      key={animate === "loop" ? "loop" : playCount}
      className={combinedClass}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flexShrink: 0,
        opacity: muted ? 0.52 : 1,
        ...style,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        style={{ display: "block", overflow: "visible" }}
      >
        {renderSoftIcon(name, color)}
      </svg>
    </span>
  );
}
