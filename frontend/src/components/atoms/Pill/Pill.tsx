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
      background={selected ? colors.ink : colors.surface}
      borderColor={selected ? colors.ink : colors.border}
      borderWidth={1}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        minHeight: 42,
        padding: "0 15px",
        color: selected ? colors.white : colors.textSecondary,
        fontSize: 13,
        fontWeight: 700,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {icon && (
        <Icon
          name={icon}
          size={16}
          color={selected ? "#C7EFDF" : undefined}
        />
      )}
      <span>{label}</span>
    </Squircle>
  );
}
