import { useId } from "react";
import type { BrandLogoProps } from "./BrandLogo.types";

/**
 * Adil (sol mavi A kanadı) ve Sevgi (sağ mercan-pembe S kanadı) için
 * 4 parçalı animasyonlu, soft ve kontursuz kalp logosu.
 * Path: src/components/atoms/BrandLogo/BrandLogo.tsx
 */
export function BrandLogo({
  size = 38,
  animated = false,
  mode,
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, "");
  const effectiveMode = mode ?? (animated ? "pulse" : "static");
  const modeClass =
    effectiveMode === "intro"
      ? "adse-logo-intro"
      : effectiveMode === "pulse"
        ? "adse-logo-pulse"
        : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="ADSE Adil ve Sevgi logosu"
      className={modeClass}
      style={{ flexShrink: 0, overflow: "visible" }}
    >
      <defs>
        <linearGradient id={`${uid}bg`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="100%" stopColor="#FCEBE2" />
        </linearGradient>
        <linearGradient id={`${uid}adil`} x1="22" y1="24" x2="62" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#769EFF" />
          <stop offset="100%" stopColor="#315EF5" />
        </linearGradient>
        <linearGradient id={`${uid}sevgi`} x1="98" y1="24" x2="58" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF9A8B" />
          <stop offset="100%" stopColor="#F46B8A" />
        </linearGradient>
        <linearGradient id={`${uid}core`} x1="50" y1="54" x2="70" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C7EFDF" />
          <stop offset="100%" stopColor="#FFE5A8" />
        </linearGradient>
      </defs>

      <g className="logo-part-bg">
        <rect x="2" y="2" width="116" height="116" rx="34" fill={`url(#${uid}bg)`} />
        <circle cx="24" cy="26" r="6" fill="#D9E4FF" opacity="0.7" />
        <circle cx="96" cy="94" r="7" fill="#FFD9CF" opacity="0.75" />
      </g>

      <g className="logo-part-adil">
        <path
          d="M60 95C60 95 24 74 24 47C24 33 35 23 47 23C55 23 60 28 63 34C57 41 54 50 55 60C57 70 63 80 60 95Z"
          fill={`url(#${uid}adil)`}
        />
      </g>

      <g className="logo-part-sevgi">
        <path
          d="M60 95C57 80 63 70 65 60C66 50 63 41 57 34C60 28 65 23 73 23C85 23 96 33 96 47C96 74 60 95 60 95Z"
          fill={`url(#${uid}sevgi)`}
        />
      </g>

      <g className="logo-part-core">
        <path
          d="M60 75C60 75 50 68 50 60C50 55.5 53.5 52 57.5 52C59.3 52 60 53 60 53C60 53 60.7 52 62.5 52C66.5 52 70 55.5 70 60C70 68 60 75 60 75Z"
          fill={`url(#${uid}core)`}
        />
      </g>
    </svg>
  );
}
