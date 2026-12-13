import { getPartners } from "@/utils/partners";
import { useAppStore } from "@/hooks/useAppStore";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { BadgeProps } from "./Badge.types";

/**
 * Yumuşak squircle etiket rozeti (Kişi veya özel).
 * Path: src/components/atoms/Badge/Badge.tsx
 */
export function Badge({ label, partner, background, color }: BadgeProps) {
  const { state } = useAppStore();
  const partners = getPartners(state);
  const partnerInfo = partner ? partners[partner] : null;
  const bg = background ?? (partner === "adil" ? colors.lavenderSoft : partner === "sevgi" ? colors.roseSoft : colors.mintSoft);
  const fg = color ?? (partner === "adil" ? colors.blue : partner === "sevgi" ? colors.primary : colors.secondary);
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
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      {partnerInfo && (
        <Squircle
          as="span"
          radius={3}
          background={partner === "adil" ? colors.blue : colors.primary}
          style={{
            width: 6,
            height: 6,
            flexShrink: 0,
          }}
        />
      )}
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{text}</span>
    </Squircle>
  );
}
