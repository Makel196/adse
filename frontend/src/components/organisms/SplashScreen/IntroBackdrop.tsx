import { useId } from "react";
import { colors, cornerSmoothing, radii } from "@/constants/theme";
import { getSquircleGeometry } from "@/utils/squircleGeometry";

const cardPath = (w: number, h: number, r: number = radii.sm) =>
  getSquircleGeometry(w, h, r, cornerSmoothing)?.path ?? "";

const ticketCard = cardPath(68, 52, radii.sm);
const piggyCard = cardPath(64, 54, radii.sm);
const noteCard = cardPath(66, 52, radii.sm);
const placeCard = cardPath(62, 54, radii.sm);

/**
 * Kestrim IntroBackdrop estetiğinden esinlenen Adil & Sevgi sahne arka planı.
 * Path: src/components/organisms/SplashScreen/IntroBackdrop.tsx
 */
export function IntroBackdrop({ size = 320 }: { size?: number }) {
  const uid = `intro${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 320 320"
      fill="none"
      aria-hidden="true"
      style={{ pointerEvents: "none", display: "block" }}
    >
      <defs>
        <radialGradient id={`${uid}Glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.mint} stopOpacity={0.42} />
          <stop offset="55%" stopColor={colors.coralSoft} stopOpacity={0.22} />
          <stop offset="100%" stopColor={colors.background} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${uid}Ground`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.brandInk} stopOpacity={0.09} />
          <stop offset="100%" stopColor={colors.brandInk} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`${uid}Paper`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.surfaceRaised} />
          <stop offset="100%" stopColor={colors.surface} />
        </linearGradient>
      </defs>

      <ellipse cx={160} cy={160} rx={148} ry={142} fill={`url(#${uid}Glow)`} />
      <ellipse cx={160} cy={272} rx={76} ry={13} fill={`url(#${uid}Ground)`} />

      {/* Kesikli yörünge yayları */}
      <g
        stroke={colors.border}
        strokeWidth={1.6}
        strokeDasharray="4 8"
        strokeLinecap="round"
        opacity={0.85}
      >
        <path d="M84 64 C126 32 198 34 238 62" />
        <path d="M274 114 C298 148 296 196 270 226" />
        <path d="M236 272 C192 296 128 296 84 270" />
        <path d="M42 214 C20 180 24 140 46 112" />
      </g>

      {/* Soft parıltı damlaları */}
      <circle cx={110} cy={42} r={5} fill={colors.mint} />
      <circle cx={284} cy={176} r={5} fill={colors.peach} />
      <circle cx={102} cy={280} r={4.5} fill={colors.primarySoft} />
      <circle cx={232} cy={46} r={4} fill={colors.roseSoft} />

      {/* Sol Üst Kart: Sinema Gecesi */}
      <g className="splash-card-a" transform="translate(18 48)">
        <path d={ticketCard} transform="translate(0 5)" fill={colors.ink} opacity={0.04} />
        <path d={ticketCard} fill={`url(#${uid}Paper)`} />
        <rect x={10} y={10} width={48} height={14} rx={6} fill={colors.primarySoft} />
        <path d="M31 14L38 17L31 20Z" fill={colors.primary} />
        <rect x={10} y={30} width={34} height={5} rx={2.5} fill={colors.lavenderSoft} />
        <rect x={10} y={39} width={22} height={4} rx={2} fill={colors.coralSoft} />
      </g>

      {/* Sağ Üst Kart: Ortak Kumbara */}
      <g className="splash-card-b" transform="translate(238 56)">
        <path d={piggyCard} transform="translate(0 5)" fill={colors.ink} opacity={0.04} />
        <path d={piggyCard} fill={`url(#${uid}Paper)`} />
        <circle cx={32} cy={21} r={11} fill={colors.mintSoft} />
        <circle cx={32} cy={21} r={5.5} fill={colors.gold} />
        <rect x={14} y={38} width={36} height={6} rx={3} fill={colors.mint} />
      </g>

      {/* Sol Alt Kart: Aşk Notu */}
      <g className="splash-card-b" transform="translate(22 204)">
        <path d={noteCard} transform="translate(0 5)" fill={colors.ink} opacity={0.04} />
        <path d={noteCard} fill={`url(#${uid}Paper)`} />
        <path
          d="M24 27C24 27 16 21.5 16 16.8C16 14.3 18 12.5 20.4 12.5C21.8 12.5 23 13.2 24 14.3C25 13.2 26.2 12.5 27.6 12.5C30 12.5 32 14.3 32 16.8C32 21.5 24 27 24 27Z"
          fill={colors.rose}
        />
        <rect x={38} y={16} width={18} height={4.5} rx={2.25} fill={colors.roseSoft} />
        <rect x={38} y={24} width={14} height={4.5} rx={2.25} fill={colors.peach} />
        <rect x={14} y={36} width={38} height={5} rx={2.5} fill={colors.surfaceAlt} />
      </g>

      {/* Sağ Alt Kart: Gezi & Pusula */}
      <g className="splash-card-a" transform="translate(236 206)">
        <path d={placeCard} transform="translate(0 5)" fill={colors.ink} opacity={0.04} />
        <path d={placeCard} fill={`url(#${uid}Paper)`} />
        <circle cx={31} cy={22} r={11} fill={colors.coralSoft} />
        <path d="M36 17L32.5 24.5L26 27L29.5 19.5L36 17Z" fill={colors.coral} />
        <rect x={14} y={39} width={34} height={5} rx={2.5} fill={colors.primarySoft} />
      </g>
    </svg>
  );
}
