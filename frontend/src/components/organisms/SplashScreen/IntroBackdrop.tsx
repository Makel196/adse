import { SceneTile } from "@/components/atoms/SceneTile";
import { colors } from "@/constants/theme";

export function IntroBackdrop({ size = 320 }: { size?: number }) {
  return (
    <svg
      className="entrance-backdrop"
      width={size}
      height={size}
      viewBox="0 0 320 320"
      fill="none"
      aria-hidden="true"
    >
      <circle className="entrance-halo" cx="160" cy="160" r="134" fill={colors.primarySoft} />
      <circle className="entrance-halo-inner" cx="160" cy="160" r="110" fill={colors.cardLavender} />

      {/* Position stays on the outer group while the inner group enters. */}
      <g transform="translate(12 52) rotate(-12 28 23)">
        <g className="entrance-token entrance-token-film">
          <SceneTile width={56} height={46} fill={colors.cardLavender} />
          <rect x="10" y="10" width="36" height="26" rx="8" fill={colors.lavender} />
          <path d="M25 17L35 23L25 29Z" fill={colors.onPrimary} />
          <rect x="13" y="13" width="3" height="4" rx="1.5" fill={colors.onPrimary} />
          <rect x="13" y="29" width="3" height="4" rx="1.5" fill={colors.onPrimary} />
        </g>
      </g>
      <g transform="translate(251 66) rotate(10 25 23)">
        <g className="entrance-token entrance-token-savings">
          <SceneTile width={50} height={46} fill={colors.cardMint} />
          <ellipse cx="24" cy="26" rx="14" ry="10" fill={colors.mint} />
          <rect x="15" y="32" width="5" height="5" rx="2.5" fill={colors.mint} />
          <rect x="29" y="32" width="5" height="5" rx="2.5" fill={colors.mint} />
          <circle cx="26" cy="12" r="7" fill={colors.gold} />
          <rect x="24.5" y="8" width="3" height="8" rx="1.5" fill={colors.onPrimary} />
          <circle cx="32" cy="24" r="1.7" fill={colors.secondary} />
        </g>
      </g>
      <g transform="translate(22 236) rotate(-9 26 23)">
        <g className="entrance-token entrance-token-poem">
          <SceneTile width={52} height={46} fill={colors.cardRose} />
          <rect x="12" y="12" width="28" height="5" rx="2.5" fill={colors.rose} />
          <rect x="12" y="21" width="22" height="4" rx="2" fill={colors.coral} />
          <rect x="12" y="29" width="26" height="4" rx="2" fill={colors.rose} />
        </g>
      </g>
      <g transform="translate(250 232) rotate(12 25 24)">
        <g className="entrance-token entrance-token-place">
          <SceneTile width={50} height={48} fill={colors.cardGold} />
          <path d="M25 36S13 25 13 18.5C13 12.2 18.1 8 25 8S37 12.2 37 18.5C37 25 25 36 25 36Z" fill={colors.gold} />
          <circle cx="25" cy="19" r="4.5" fill={colors.onPrimary} />
        </g>
      </g>

      <circle className="entrance-light entrance-light-one" cx="102" cy="28" r="5" fill={colors.gold} />
      <circle className="entrance-light entrance-light-two" cx="287" cy="167" r="4" fill={colors.mint} />
      <circle className="entrance-light entrance-light-three" cx="113" cy="293" r="4" fill={colors.rose} />
      <path className="entrance-light entrance-light-four" d="M209 19C210 26 212 28 219 29C212 30 210 32 209 39C208 32 206 30 199 29C206 28 208 26 209 19Z" fill={colors.lavender} />
    </svg>
  );
}
