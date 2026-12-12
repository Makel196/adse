import React from "react";
import { radii } from "@/constants/theme";
import { useSquircle } from "@/hooks/useSquircle";
import type { SquircleProps } from "./Squircle.types";

/**
 * Kestrim'deki figma-squircle tabanlı continuous corner konteyneri.
 * Path: src/components/atoms/Squircle/Squircle.tsx
 */
export function Squircle({
  radius = radii.card,
  background = "transparent",
  borderColor = "transparent",
  borderWidth = 0,
  clip = false,
  as = "div",
  type = "button",
  disabled,
  onClick,
  className,
  style,
  children,
  ...rest
}: SquircleProps) {
  const { attachRef, geometry } = useSquircle(radius);
  const isCircular = radius >= 999;

  const sharedStyle: React.CSSProperties = {
    position: "relative",
    borderRadius: isCircular ? "999px" : `${radius}px`,
    ...(geometry && !isCircular && clip
      ? { clipPath: `path("${geometry.path}")` }
      : {}),
    ...(!geometry || isCircular
      ? {
          background,
          ...(borderWidth > 0 ? { border: `${borderWidth}px solid ${borderColor}` } : {}),
        }
      : {
          background: "transparent",
          border: "none",
        }),
    ...style,
  };

  const paintLayer =
    geometry && !isCircular ? (
      <svg
        width={geometry.width}
        height={geometry.height}
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 0,
        }}
      >
        <path d={geometry.path} fill={background} />
        {borderWidth > 0 && borderColor !== "transparent" && (
          <path
            d={geometry.path}
            fill="none"
            stroke={borderColor}
            strokeWidth={borderWidth * 2}
          />
        )}
      </svg>
    ) : null;

  if (as === "button") {
    return (
      <button
        ref={attachRef as React.Ref<HTMLButtonElement>}
        type={type}
        disabled={disabled}
        onClick={onClick}
        className={className}
        style={sharedStyle}
        {...rest}
      >
        {paintLayer}
        <span
          style={{
            position: "relative",
            zIndex: 1,
            display: "contents",
          }}
        >
          {children}
        </span>
      </button>
    );
  }

  return (
    <div
      ref={attachRef as React.Ref<HTMLDivElement>}
      onClick={onClick}
      className={className}
      style={sharedStyle}
      {...rest}
    >
      {paintLayer}
      {children}
    </div>
  );
}
