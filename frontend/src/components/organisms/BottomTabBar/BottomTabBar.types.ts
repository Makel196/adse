import type { TabDefinition, TabId } from "@/constants/navigation";

export interface BottomTabBarProps {
  tabs: TabDefinition[];
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
}
