import { ToastBanner } from "@/components/molecules/ToastBanner";
import { AppHeader } from "@/components/organisms/AppHeader";
import { BottomTabBar } from "@/components/organisms/BottomTabBar";
import { SyncSettingsSheet } from "@/components/organisms/SyncSettingsSheet";
import { APP_TABS } from "@/constants/navigation";
import { useAppStore } from "@/hooks/useAppStore";
import type { MobileAppLayoutProps } from "./MobileAppLayout.types";

/**
 * Sabit başlık, akıcı kaydırılabilir içerik ve Kestrim çentikli alt menü kabuğu.
 * Path: src/components/templates/MobileAppLayout/MobileAppLayout.tsx
 */
export function MobileAppLayout({ children }: MobileAppLayoutProps) {
  const { activeTab, setActiveTab, toast } = useAppStore();

  return (
    <div className="app-phone-shell">
      <ToastBanner toast={toast} />
      <AppHeader />
      <main className="app-scroll-area no-scrollbar">
        <div key={activeTab} className="anim-screen-enter">
          {children}
        </div>
      </main>
      <BottomTabBar
        tabs={APP_TABS}
        activeTab={activeTab}
        onSelect={setActiveTab}
      />
      <SyncSettingsSheet />
    </div>
  );
}
