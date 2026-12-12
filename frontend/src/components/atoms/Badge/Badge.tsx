import { PARTNERS } from "@shared/constants";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { BadgeProps } from "./Badge.types";

/**
 * Yumuşak squircle etiket rozeti (Adil / Sevgi veya özel).
 * Path: src/components/atoms/Badge/Badge.tsx
 */
export function Badge({ label, partner, background, color }: BadgeProps) {
  const partnerInfo = partner ? PARTNERS[partner] : null;
  const bg = background ?? partnerInfo?.soft ?? colors.mintSoft;
  const fg = color ?? partnerInfo?.badgeText ?? colors.secondary;
  const text = label ?? partnerInfo?.name ?? "";

  return (
    <Squircle
      radius={radii.xs}
      background={bg}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px",
        fontSize: 11,
        fontWeight: 700,
        color: fg,
        lineHeight: 1.2,
        flexShrink: 0,
      }}
    >
      {partnerInfo && (
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "999px",
            background: partnerInfo.accent,
          }}
        />
      )}
      <span>{text}</span>
    </Squircle>
  );
}
