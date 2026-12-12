import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { AppHeader } from "@/components/organisms/AppHeader";
import { BottomTabBar } from "@/components/organisms/BottomTabBar";
import { APP_TABS } from "@/constants/navigation";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import type { MobileAppLayoutProps } from "./MobileAppLayout.types";

/**
 * Sabit başlık, güncelleme bildirim şeridi, animasyonlu ekran alanı ve çentikli alt menü kabuğu.
 * Path: src/components/templates/MobileAppLayout/MobileAppLayout.tsx
 */
export function MobileAppLayout({ children }: MobileAppLayoutProps) {
  const { activeTab, setActiveTab, updates } = useAppStore();
  const cloud = useCloudAccount();

  return (
    <div className="app-layout">
      <AppHeader />

      {(cloud.offlineWorld || cloud.networkOnline === false) && (
        <Squircle radius={17} background={colors.goldSoft} role="status" style={{ margin: "0 14px 8px", padding: "10px 14px", color: colors.ink, fontSize: 12, lineHeight: 1.6, flexShrink: 0 }}>
          <strong>{cloud.networkOnline === false ? "Çevrimdışısın" : "Dünyan yeniden bağlanıyor"}</strong>
          <div>Değişikliklerin bu telefonda saklanır, bağlantı gelince paylaşılır.</div>
        </Squircle>
      )}

      {updates.hasUpdate && (
        <div style={{ padding: "0 14px 4px", flexShrink: 0 }}>
          <Squircle
            as="button"
            onClick={() => updates.setDialogOpen(true)}
            radius={radii.md}
            background={colors.primarySoft}
            borderColor={colors.primary}
            borderWidth={1}
            style={{
              width: "100%",
              padding: "8px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="spark" size={16} animate="loop" />
              <span style={{ fontSize: 12, fontWeight: 800, color: colors.primary }}>
                Yeni sürüm hazır (v{updates.remoteInfo?.version}) · Dokun ve güncelle
              </span>
            </div>
            <Icon name="chevron-right" size={15} color={colors.primary} />
          </Squircle>
        </div>
      )}

      <main key={activeTab} className="app-scroll-area no-scrollbar">
        <div key={activeTab} className="anim-screen-enter">
          {children}
        </div>
      </main>

      <BottomTabBar
        tabs={APP_TABS}
        activeTab={activeTab}
        onSelect={setActiveTab}
      />

    </div>
  );
}
