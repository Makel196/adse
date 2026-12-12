import { useEffect } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii, shadows } from "@/constants/theme";
import type { BottomSheetProps } from "./BottomSheet.types";

/**
 * Kestrim alttan açılan 36px squircle modal pencere.
 * Path: src/components/molecules/BottomSheet/BottomSheet.tsx
 */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 60,
        background: colors.overlay,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        padding: "24px 12px calc(12px + var(--safe-bottom))",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Squircle
        radius={radii.sheet}
        background={colors.surface}
        borderColor={colors.border}
        borderWidth={1}
        className="anim-sheet"
        style={{
          width: "100%",
          maxHeight: "86%",
          display: "flex",
          flexDirection: "column",
          padding: "16px 20px 22px",
          boxShadow: shadows.float,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: 38,
            height: 4,
            borderRadius: 999,
            background: colors.border,
            margin: "0 auto 14px",
            flexShrink: 0,
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 16,
            flexShrink: 0,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: "-0.5px",
              color: colors.ink,
            }}
          >
            {title}
          </h2>
          <Squircle
            as="button"
            onClick={onClose}
            aria-label="Kapat"
            radius={radii.md}
            background={colors.surfaceAlt}
            style={{
              width: 38,
              height: 38,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Icon name="close" size={20} />
          </Squircle>
        </div>

        <div
          className="no-scrollbar"
          style={{
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {children}
        </div>
      </Squircle>
    </div>
  );
}
