import { useEffect, useState } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import { cornerSmoothing, radii } from "@/constants/theme";
import { getSquircleGeometry } from "@/utils/squircleGeometry";
import "@/styles/entrance-motion.css";
import "@/styles/brand-reactions.css";
import type { BrandLogoProps } from "./BrandLogo.types";

const BRAND_TILE_PATH = getSquircleGeometry(512, 512, 150, cornerSmoothing)!.path;

export function BrandLogo({
  size = 40,
  animated = false,
  mode,
  interactive = false,
  className,
  style,
}: BrandLogoProps) {
  const [replay, setReplay] = useState(0);
  const [visible, setVisible] = useState(() =>
    typeof document === "undefined" || document.visibilityState !== "hidden",
  );
  const motion = interactive && replay > 0
    ? "affection"
    : mode ?? (animated ? "intro" : interactive ? "affection" : "static");
  const looping = motion === "updating" || motion === "syncing";

  useEffect(() => {
    if (!looping) return;
    const updateVisibility = () => setVisible(document.visibilityState !== "hidden");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, [looping]);

  const logo = (
    <svg
      key={`${motion}:${replay}`}
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      role={interactive ? undefined : "img"}
      aria-label={interactive ? undefined : "Birbirine sarılan iki karakter"}
      aria-hidden={interactive || undefined}
      focusable="false"
      data-brand-active={!looping || visible}
      className={`brand-motion brand-motion--${motion}${className ? ` ${className}` : ""}`}
      style={{ display: "block", flexShrink: 0, ...style }}
    >
      <path className="brand-tile" d={BRAND_TILE_PATH} fill="#FBE9E6" />
      <circle className="brand-moon" cx="419" cy="105" r="28" fill="#FFF5D7" />
      <ellipse className="brand-ground" cx="256" cy="406" rx="137" ry="22" fill="#EACDD7" />
      <g className="brand-character brand-character-adil">
        <g transform="rotate(-12 207 276)">
          <rect x="121" y="157" width="174" height="247" rx="87" fill="#AD9AE3" />
          <ellipse cx="165" cy="290" rx="16" ry="10" fill="#C8B5F2" />
          <g className="brand-eyes-adil">
            <ellipse cx="211" cy="258" rx="5.5" ry="8" fill="#51415E" />
            <ellipse cx="241" cy="258" rx="5.5" ry="8" fill="#51415E" />
          </g>
        </g>
      </g>
      <g className="brand-character brand-character-sevgi">
        <g transform="rotate(12 311 278)">
          <rect x="225" y="158" width="174" height="247" rx="87" fill="#F38F9B" />
          <ellipse cx="350" cy="290" rx="16" ry="10" fill="#F9B1B9" />
          <g className="brand-eyes-sevgi">
            <ellipse cx="260" cy="258" rx="5.5" ry="8" fill="#68424C" />
            <ellipse cx="290" cy="258" rx="5.5" ry="8" fill="#68424C" />
          </g>
        </g>
      </g>
      <g className="brand-hug brand-hug-adil">
        <path d="M171 326C190 345 226 354 269 333C286 325 299 345 285 358C248 394 186 386 159 358C144 344 157 314 171 326Z" fill="#C1ADEF" />
      </g>
      <g className="brand-hug brand-hug-sevgi">
        <path d="M341 326C322 345 286 354 243 333C226 325 213 345 227 358C264 394 326 386 353 358C368 344 355 314 341 326Z" fill="#F7ABB2" />
      </g>
      <g className="brand-heart">
        <path d="M256 185C246 174 216 157 216 138C216 120 239 113 256 131C273 113 296 120 296 138C296 157 266 174 256 185Z" fill="#D65B79" />
      </g>
      <g className="brand-spark brand-spark-left">
        <path d="M117 117C117 106 130 99 139 108C148 99 161 106 161 117C161 132 139 145 139 145C139 145 117 132 117 117Z" fill="#FFF8F5" />
      </g>
      <g className="brand-spark brand-spark-right">
        <path d="M387 169C389 181 391 184 403 186C391 188 389 191 387 203C385 191 382 188 371 186C382 184 385 181 387 169Z" fill="#FFF8F5" />
      </g>
    </svg>
  );

  if (!interactive) return logo;

  return (
    <Squircle
      as="button"
      type="button"
      radius={radii.md}
      className="brand-reaction-button"
      aria-label="ADSE simgesini canlandır"
      title="ADSE simgesini canlandır"
      onClick={() => setReplay((value) => value + 1)}
    >
      {logo}
    </Squircle>
  );
}
