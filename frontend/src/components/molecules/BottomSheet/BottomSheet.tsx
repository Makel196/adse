import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { useSquircle } from "@/hooks/useSquircle";
import { colors, radii, shadows } from "@/constants/theme";
import type { BottomSheetProps } from "./BottomSheet.types";

export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: BottomSheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const scrollFrame = useSquircle(radii.md);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const node = panel.current;
    const getFocusable = () =>
      Array.from(
        node?.querySelectorAll<HTMLElement>(
          'button, input, textarea, select, a[href], summary, [tabindex="0"]',
        ) ?? [],
      ).filter(
        (el) => !el.hasAttribute("disabled") && el.getClientRects().length > 0,
      );
    const initial = getFocusable()[0];
    initial?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      }
      if (event.key === "Tab") {
        const items = getFocusable();
        const first = items[0];
        const last = items[items.length - 1];
        if (!first) {
          event.preventDefault();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const background = document.querySelector<HTMLElement>(".app-layout");
    const wasInert = background?.hasAttribute("inert") ?? false;
    background?.setAttribute("inert", "");
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (!wasInert) background?.removeAttribute("inert");
      previous?.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const host = document.querySelector(".app-phone-shell");
  if (!host) return null;
  return createPortal(
    <div
      ref={panel}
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
        padding: "calc(20px + var(--safe-top)) calc(10px + var(--safe-right)) calc(10px + var(--safe-bottom)) calc(10px + var(--safe-left))",
        backdropFilter: "blur(3px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Squircle
        radius={radii.sheet}
        background={colors.surface}
        className="anim-sheet"
        style={{
          width: "100%",
          maxHeight: "94%",
          display: "flex",
          flexDirection: "column",
          padding: "14px 20px 22px",
          boxShadow: shadows.float,
          overflow: "hidden",
        }}
      >
        <Squircle
          radius={2}
          background={colors.border}
          aria-hidden="true"
          style={{
            width: 34,
            height: 4,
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
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: "-.6px",
              color: colors.ink,
              minWidth: 0,
              overflowWrap: "anywhere",
            }}
          >
            {title}
          </h2>
          <button
            type="button"
            className="icon-button sheet-close-button"
            onClick={onClose}
            aria-label="Kapat"
            style={{ flexShrink: 0 }}
          >
            <Squircle as="span" radius={11} background={colors.surfaceAlt} className="sheet-close-face" aria-hidden="true">
              <Icon name="close" size={18} color={colors.textSecondary} />
            </Squircle>
          </button>
        </div>
        <div
          ref={scrollFrame.attachRef}
          className="no-scrollbar"
          style={{
            overflowY: "auto",
            overflowAnchor: "none",
            scrollPaddingBlock: 12,
            clipPath: scrollFrame.geometry ? `path("${scrollFrame.geometry.path}")` : undefined,
            paddingBlock: 8,
            marginBlock: -8,
            overflowWrap: "anywhere",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            gap: 14,
            overscrollBehavior: "contain",
          }}
        >
          {children}
        </div>
      </Squircle>
    </div>,
    host,
  );
}
