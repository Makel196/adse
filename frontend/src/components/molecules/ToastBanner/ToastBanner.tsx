import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii, shadows } from "@/constants/theme";
import type { ToastBannerProps } from "./ToastBanner.types";

/**
 * Üstte süzülen bildirim bandı.
 * Path: src/components/molecules/ToastBanner/ToastBanner.tsx
 */
export function ToastBanner({ toast }: ToastBannerProps) {
  if (!toast) return null;

  const bg =
    toast.tone === "danger"
      ? colors.dangerSoft
      : toast.tone === "success"
        ? colors.mintSoft
        : colors.surface;
  const fg =
    toast.tone === "danger"
      ? colors.danger
      : toast.tone === "success"
        ? colors.green
        : colors.ink;

  return (
    <div
      className="anim-pop"
      role={toast.tone === "danger" ? "alert" : "status"}
      style={{
        position: "absolute",
        top: "calc(12px + var(--safe-top))",
        left: "calc(16px + var(--safe-left))",
        right: "calc(16px + var(--safe-right))",
        zIndex: 80,
        pointerEvents: "none",
        display: "flex",
        justifyContent: "center",
      }}
    >
      <Squircle
        radius={radii.md}
        background={bg}
        borderColor={toast.tone === "success" ? colors.green : colors.border}
        borderWidth={1}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 14px",
          color: fg,
          fontSize: 13,
          fontWeight: 700,
          boxShadow: shadows.float,
          maxWidth: "100%",
        }}
      >
        <Icon
          name={toast.tone === "danger" ? "close" : toast.tone === "success" ? "check" : "spark"}
          size={18}
          color={toast.tone === "danger" ? fg : undefined}
        />
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{toast.text}</span>
      </Squircle>
    </div>
  );
}
