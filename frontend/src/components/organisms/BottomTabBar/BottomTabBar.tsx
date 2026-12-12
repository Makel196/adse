import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii, shadows } from "@/constants/theme";
import type { BottomTabBarProps } from "./BottomTabBar.types";

const INDICATOR_SIZE = 48;
const NOTCH_WIDTH = 72;

/**
 * Kestrim app/(tabs)/_layout.tsx ile birebir aynı çentikli yüzen alt tab bar.
 * Path: src/components/organisms/BottomTabBar/BottomTabBar.tsx
 */
export function BottomTabBar({ tabs, activeTab, onSelect }: BottomTabBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const [tapCount, setTapCount] = useState(0);

  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;
    const measure = () => setTrackWidth(node.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const selectedIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab),
  );
  const selectedItem = tabs[selectedIndex] ?? tabs[0];
  const cellWidth = tabs.length > 0 ? trackWidth / tabs.length : 0;
  const indicatorLeft =
    selectedIndex * cellWidth + (cellWidth - INDICATOR_SIZE) / 2;

  return (
    <nav
      aria-label="Ana menü"
      style={{
        position: "relative",
        background: colors.background,
        paddingTop: 26,
        paddingLeft: 14,
        paddingRight: 14,
        paddingBottom: "calc(10px + var(--safe-bottom))",
        flexShrink: 0,
      }}
    >
      {/* Yumuşak yukarı geçiş gölgesi */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: -16,
          height: 16,
          background: `linear-gradient(to bottom, rgba(246,244,239,0), ${colors.background})`,
          pointerEvents: "none",
        }}
      />

      <Squircle
        radius={radii.navigation}
        background={colors.surface}
        borderColor={colors.border}
        borderWidth={1}
        style={{
          width: "100%",
          height: 64,
          padding: 4,
          boxShadow: shadows.card,
          position: "relative",
        }}
      >
        <div
          ref={trackRef}
          role="tablist"
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
          }}
        >
          {trackWidth > 0 && selectedItem && (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                top: -24,
                width: INDICATOR_SIZE,
                height: INDICATOR_SIZE,
                transform: `translateX(${indicatorLeft}px)`,
                transition: "transform 340ms cubic-bezier(0.22, 1.22, 0.36, 1)",
                zIndex: 2,
                pointerEvents: "none",
              }}
            >
              <svg
                width={NOTCH_WIDTH}
                height={36}
                viewBox="0 0 72 36"
                style={{
                  position: "absolute",
                  left: -(NOTCH_WIDTH - INDICATOR_SIZE) / 2,
                  top: 19,
                  zIndex: 1,
                  pointerEvents: "none",
                }}
              >
                <path
                  d="M0 0H72V1C62 1 64 32 36 32C8 32 10 1 0 1Z"
                  fill={colors.background}
                />
                <path
                  d="M0 1C10 1 8 32 36 32C64 32 62 1 72 1"
                  fill="none"
                  stroke={colors.border}
                  strokeWidth={1}
                />
              </svg>

              <div
                style={{
                  position: "relative",
                  zIndex: 2,
                  width: INDICATOR_SIZE,
                  height: INDICATOR_SIZE,
                  borderRadius: "999px",
                  background: colors.ink,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 6px 18px rgba(23, 39, 39, 0.22)",
                }}
              >
                <Icon name={selectedItem.icon} size={23} trigger={`${selectedItem.id}-${tapCount}`} />
              </div>
            </div>
          )}

          {tabs.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={tab.label}
                onClick={() => {
                  setTapCount((c) => c + 1);
                  onSelect(tab.id);
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 76,
                  marginTop: -22,
                  paddingTop: 22,
                  paddingBottom: 4,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-start",
                  gap: 2,
                  position: "relative",
                  zIndex: 3,
                }}
              >
                <span
                  style={{
                    width: INDICATOR_SIZE,
                    height: 30,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: selected ? 0 : 1,
                    transition: "opacity 160ms ease",
                  }}
                >
                  <Icon name={tab.icon} size={22} muted={!selected} />
                </span>
                <span
                  style={{
                    fontSize: 10,
                    lineHeight: "14px",
                    fontWeight: selected ? 800 : 600,
                    color: selected ? colors.ink : colors.textSecondary,
                    whiteSpace: "nowrap",
                  }}
                >
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </Squircle>
    </nav>
  );
}
