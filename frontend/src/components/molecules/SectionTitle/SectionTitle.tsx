import { Icon } from "@/components/atoms/Icon";
import { colors } from "@/constants/theme";
import type { SectionTitleProps } from "./SectionTitle.types";

/**
 * Bölüm başlığı ve opsiyonel sağ aksiyon linki.
 * Path: src/components/molecules/SectionTitle/SectionTitle.tsx
 */
export function SectionTitle({
  title,
  subtitle,
  actionLabel,
  onAction,
}: SectionTitleProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h2
          style={{
            margin: 0,
            fontSize: 17,
              fontWeight: 800,
            letterSpacing: "-0.4px",
            color: colors.ink,
          }}
        >
          {title}
        </h2>
        {subtitle && (
          <span style={{ fontSize: 12, fontWeight: 500, color: colors.textSecondary }}>
            {subtitle}
          </span>
        )}
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: 12,
            fontWeight: 700,
            color: colors.primary,
            padding: "6px 8px",
            minHeight: 44,
            flexShrink: 0,
          }}
        >
          <span>{actionLabel}</span>
          <Icon name="chevron-right" size={14} color={colors.primary} />
        </button>
      )}
    </div>
  );
}
