import { useEffect, useRef } from "react";
import { registerIconMotion } from "@/services/iconMotion";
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
  animate = "auto",
  trigger,
  style,
  className,
}: IconProps) {
  const elementRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef<ReturnType<typeof registerIconMotion> | null>(null);
  const prevTriggerRef = useRef(trigger);

  useEffect(() => {
    if (!elementRef.current) return;
    const motion = registerIconMotion(elementRef.current, animate);
    motionRef.current = motion;
    return () => {
      motion.dispose();
      if (motionRef.current === motion) motionRef.current = null;
    };
  }, [animate, name]);

  useEffect(() => {
    if (trigger !== undefined && trigger !== prevTriggerRef.current) {
      prevTriggerRef.current = trigger;
      motionRef.current?.replay();
    }
  }, [trigger]);

  const baseClass = `adse-icon adse-icon-${name}`;
  const combinedClass = className ? `${baseClass} ${className}` : baseClass;

  return (
    <span
      ref={elementRef}
      className={combinedClass}
      data-adse-icon={name}
      data-icon-motion={animate}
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
