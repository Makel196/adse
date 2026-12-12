import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { EmptyStateProps } from "./EmptyState.types";

/**
 * Kestrim tarzı 88px mint squircle ikon kutulu boş durum bileşeni.
 * Path: src/components/molecules/EmptyState/EmptyState.tsx
 */
export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        padding: "36px 20px",
        gap: 12,
      }}
    >
      <div style={{ position: "relative", marginBottom: 4 }}>
        <Squircle
          radius={radii.card}
          background={colors.mint}
          style={{
            width: 84,
            height: 84,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={36} animate="loop" />
        </Squircle>
        <div
          style={{
            position: "absolute",
            right: -4,
            top: -4,
            width: 22,
            height: 22,
            borderRadius: "8px",
            background: colors.peach,
            transform: "rotate(12deg)",
          }}
        />
      </div>

      <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: colors.ink }}>
        {title}
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: 13,
          lineHeight: 1.5,
          color: colors.textSecondary,
          maxWidth: 290,
        }}
      >
        {description}
      </p>

      {actionLabel && onAction && (
        <Button variant="primary" size="md" icon="plus" onClick={onAction} style={{ marginTop: 4 }}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
