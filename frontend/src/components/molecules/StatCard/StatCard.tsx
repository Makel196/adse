import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import type { StatCardProps } from "./StatCard.types";

/**
 * Ana ekran 2x2 özet istatistik kartı.
 * Path: src/components/molecules/StatCard/StatCard.tsx
 */
export function StatCard({
  icon,
  iconBg,
  value,
  label,
  hint,
  onClick,
}: StatCardProps) {
  return (
    <Surface
      onClick={onClick}
      radius={radii.lg}
      padding={14}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Squircle
          radius={radii.sm}
          background={iconBg}
          style={{
            width: 38,
            height: 38,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={21} animate="once" />
        </Squircle>
        <Icon name="chevron-right" size={16} muted />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            fontSize: 18,
            fontWeight: 800,
            letterSpacing: "-0.5px",
            color: colors.ink,
          }}
        >
          {value}
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: colors.textSecondary }}>
          {label}
        </span>
        {hint && (
          <span style={{ fontSize: 11, fontWeight: 500, color: colors.muted }}>
            {hint}
          </span>
        )}
      </div>
    </Surface>
  );
}
