import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { SyncStatusChipProps } from "./SyncStatusChip.types";

/**
 * Üst menüde online eşitleme durumunu gösterir ve ayar penceresini açar.
 * Path: src/components/molecules/SyncStatusChip/SyncStatusChip.tsx
 */
export function SyncStatusChip({ status, onClick }: SyncStatusChipProps) {
  const dotColor =
    status === "synced"
      ? colors.green
      : status === "syncing"
        ? colors.primary
        : status === "error"
          ? colors.danger
          : colors.muted;

  const label =
    status === "synced"
      ? "Online"
      : status === "syncing"
        ? "Eşit..."
        : status === "error"
          ? "Hata"
          : "Bağla";

  return (
    <Squircle
      as="button"
      onClick={onClick}
      aria-label="Online Eşitleme Ayarları"
      radius={radii.md}
      background={colors.surface}
      borderColor={colors.border}
      borderWidth={1}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "5px 8px",
        fontSize: 11,
        fontWeight: 700,
        color: colors.ink,
      }}
    >
      <Squircle
        as="span"
        radius={3.5}
        background={dotColor}
        style={{
          width: 7,
          height: 7,
        }}
      />
      <span>{label}</span>
      <Icon name="cloud" size={15} />
    </Squircle>
  );
}
