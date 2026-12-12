import { getPartners } from "@/utils/partners";
import { useAppStore } from "@/hooks/useAppStore";
import type { PartnerId } from "@shared/types";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { PartnerSwitchProps } from "./PartnerSwitch.types";

/**
 * İki kişi arasında hızlı profil geçiş kapsülü.
 * Path: src/components/molecules/PartnerSwitch/PartnerSwitch.tsx
 */
export function PartnerSwitch({ activePartner, onSelect }: PartnerSwitchProps) {
  const { state } = useAppStore();
  const partners = getPartners(state);
  const list: PartnerId[] = ["adil", "sevgi"];

  return (
    <Squircle
      radius={radii.md}
      background={colors.surfaceAlt}
      borderColor={colors.border}
      borderWidth={1}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: 3,
        gap: 3,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      {list.map((id) => {
        const info = partners[id];
        const selected = activePartner === id;
        return (
          <Squircle
            key={id}
            as="button"
            onClick={() => onSelect(id)}
            radius={radii.sm}
            background={selected ? (id === "adil" ? colors.lavenderSoft : colors.roseSoft) : "transparent"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "4px 9px",
              minHeight: 44,
              minWidth: 0,
              fontSize: 11,
              fontWeight: 700,
              color: selected ? colors.ink : colors.textSecondary,
              transition: "all 160ms ease",
            }}
          >
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{info.name}</span>
          </Squircle>
        );
      })}
    </Squircle>
  );
}
