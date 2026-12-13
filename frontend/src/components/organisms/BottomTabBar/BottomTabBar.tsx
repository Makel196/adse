import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { BottomTabBarProps } from "./BottomTabBar.types";
import { useLayoutEffect, useRef } from "react";

export function BottomTabBar({ tabs, activeTab, onSelect }: BottomTabBarProps) {
  const navigationRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const navigation = navigationRef.current;
    const layout = navigation?.closest<HTMLElement>(".app-layout");
    if (!navigation || !layout) return;
    const measure = () => {
      layout.style.setProperty("--bottom-navigation-height", `${navigation.offsetHeight}px`);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(navigation);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      layout.style.removeProperty("--bottom-navigation-height");
    };
  }, []);

  return (
    <nav ref={navigationRef} className="bottom-navigation" aria-label="Ana menü">
      <Squircle radius={radii.card} background={colors.surface} className="bottom-navigation-track" role="tablist" style={{ boxShadow: "var(--shadow-card)" }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab}
            aria-label={tab.label}
            className={`nav-tab ${tab.id === activeTab ? "selected" : ""}`}
            onClick={() => onSelect(tab.id)}
          >
            <Squircle
              as="span"
              radius={radii.navigation}
              background={tab.id === activeTab ? {
                home: colors.primarySoft,
                movies: colors.lavenderSoft,
                savings: colors.cardMint,
                games: colors.cardGold,
                explore: colors.cardRose,
              }[tab.id] : "transparent"}
              className={`nav-icon nav-${tab.id}`}
            >
              <Icon name={tab.icon} size={25} />
            </Squircle>
            <span>{tab.shortLabel}</span>
          </button>
        ))}
      </Squircle>
    </nav>
  );
}
