import React, { useId, useState } from "react";
import { maxCornerRadius, radii } from "@/constants/theme";
import { useSquircle } from "@/hooks/useSquircle";
import type { SquircleProps } from "./Squircle.types";

/** One continuous curve paints backgrounds, gradients, borders and focus. */
export function Squircle({
  radius = radii.card, background = "transparent", borderColor = "transparent",
  borderWidth = 0, clip = false, as = "div", type = "button", disabled,
  onClick, onFocus, onBlur, className, style, children, ...rest
}: SquircleProps) {
  const resolvedRadius = Math.max(0, Math.min(radius, maxCornerRadius));
  const { attachRef, geometry } = useSquircle(resolvedRadius);
  const [focused, setFocused] = useState(false);
  const clipId = `sq-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const {
    background: styleBackground, backgroundColor, backgroundImage,
    boxShadow, borderRadius: _radius, ...layoutStyle
  } = style ?? {};
  const paint = styleBackground ?? backgroundColor ?? background;
  const usesImage = (backgroundImage && backgroundImage !== "none") || /(?:gradient|url)\(/.test(String(paint));
  const paintedShadow = boxShadow && boxShadow !== "none" ? `drop-shadow(${boxShadow})` : undefined;
  const paintLayer = geometry ? (
    <svg className="squircle-paint" width={geometry.width} height={geometry.height}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      preserveAspectRatio="none" aria-hidden="true" focusable="false"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: -1, overflow: "visible" }}>
      <defs><clipPath id={clipId}><path d={geometry.path} /></clipPath></defs>
      {usesImage ? (
        <foreignObject width={geometry.width} height={geometry.height} clipPath={`url(#${clipId})`}>
          <div style={{ width: "100%", height: "100%", background: paint, ...(backgroundImage ? { backgroundImage } : {}) }} />
        </foreignObject>
      ) : <path d={geometry.path} fill={String(paint)} />}
      {borderWidth > 0 && borderColor !== "transparent" && (
        <path d={geometry.path} fill="none" stroke={borderColor} strokeWidth={borderWidth * 2} clipPath={`url(#${clipId})`} />
      )}
      <path className="squircle-focus-ring" d={geometry.path} fill="none" stroke="var(--lavender)" strokeWidth={3} opacity={focused ? 1 : 0} />
    </svg>
  ) : null;
  const props = {
    ...rest, ref: attachRef,
    ...(as === "button" ? { type, disabled } : {}),
    onClick, className,
    "data-squircle": as, "data-squircle-radius": resolvedRadius,
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      const ownsFocus = event.target === event.currentTarget || (as === "details" && event.target.tagName === "SUMMARY");
      let visible = ownsFocus;
      try { visible = ownsFocus && event.target.matches(":focus-visible"); } catch { /* Preserve visible focus on older engines. */ }
      setFocused(visible); onFocus?.(event);
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => { setFocused(false); onBlur?.(event); },
    style: {
      position: "relative", isolation: "isolate", borderRadius: geometry ? 0 : resolvedRadius,
      ...layoutStyle,
      background: geometry ? "transparent" : paint,
      border: geometry ? "none" : borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : undefined,
      boxShadow: geometry ? "none" : boxShadow,
      ...(geometry && paintedShadow ? { filter: `${layoutStyle.filter && layoutStyle.filter !== "none" ? layoutStyle.filter + " " : ""}${paintedShadow}` } : {}),
      ...(geometry && clip ? { clipPath: `path("${geometry.path}")` } : {}),
    } as React.CSSProperties,
  };
  // Closed details only renders summary; its positioned paint still fills the details box.
  const content = as === "details" ? React.Children.map(children, (child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === "summary"
      ? React.cloneElement(child, {}, paintLayer, child.props.children)
      : child,
  ) : <>{paintLayer}{children}</>;
  return React.createElement(as, props, content);
}
