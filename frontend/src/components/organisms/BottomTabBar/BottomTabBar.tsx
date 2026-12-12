import { Icon } from "@/components/atoms/Icon";
import type { BottomTabBarProps } from "./BottomTabBar.types";

export function BottomTabBar({ tabs, activeTab, onSelect }: BottomTabBarProps) {
  return (
    <nav className="bottom-navigation" aria-label="Ana menü">
      <div className="bottom-navigation-track" role="tablist">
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
            <span className={`nav-icon nav-${tab.id}`}>
              <Icon name={tab.icon} size={25} />
            </span>
            <span>{tab.shortLabel}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
