import type { PartnerId } from "@shared/types";
import { PARTNERS } from "@shared/constants";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { PartnerSwitchProps } from "./PartnerSwitch.types";

/**
 * Adil ↔ Sevgi hızlı profil geçiş kapsülü.
 * Path: src/components/molecules/PartnerSwitch/PartnerSwitch.tsx
 */
export function PartnerSwitch({ activePartner, onSelect }: PartnerSwitchProps) {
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
      }}
    >
      {list.map((id) => {
        const info = PARTNERS[id];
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
              fontSize: 11,
              fontWeight: 700,
              color: selected ? colors.ink : colors.textSecondary,
              transition: "all 160ms ease",
            }}
          >
            <span>{info.name}</span>
          </Squircle>
        );
      })}
    </Squircle>
  );
}
