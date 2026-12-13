import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { PillProps } from "./Pill.types";

/**
 * Kestrim 20px squircle filtre hapı.
 * Path: src/components/atoms/Pill/Pill.tsx
 */
export function Pill({ label, selected = false, icon, onClick }: PillProps) {
  return (
    <Squircle
      as="button"
      onClick={onClick}
      aria-pressed={selected}
      radius={radii.md}
      background={selected ? colors.primarySoft : colors.surface}
      borderWidth={0}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        minHeight: 44,
        maxWidth: "100%",
        padding: "8px 15px",
        color: selected ? colors.primary : colors.textSecondary,
        fontSize: 13,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {icon && (
        <Icon
          name={icon}
          size={16}
          color={selected ? colors.primary : undefined}
        />
      )}
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    </Squircle>
  );
}
