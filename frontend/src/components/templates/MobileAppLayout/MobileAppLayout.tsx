import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Button } from "@/components/atoms/Button";
import { AppHeader } from "@/components/organisms/AppHeader";
import { BottomTabBar } from "@/components/organisms/BottomTabBar";
import { APP_TABS } from "@/constants/navigation";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import type { MobileAppLayoutProps } from "./MobileAppLayout.types";
import { getNativeUpdate } from "@/utils/nativeUpdate";
import { usePlayerQuiet } from "@/services/playerQuietService";

/**
 * Sabit başlık, güncelleme bildirim şeridi, animasyonlu ekran alanı ve çentikli alt menü kabuğu.
 * Path: src/components/templates/MobileAppLayout/MobileAppLayout.tsx
 */
export function MobileAppLayout({ children }: MobileAppLayoutProps) {
  const playerQuiet = usePlayerQuiet();
  const { activeTab, setActiveTab, updates } = useAppStore();
  const cloud = useCloudAccount();
  const nativeUpdate = getNativeUpdate(
    typeof navigator !== "undefined" ? navigator.userAgent : "",
    updates.remoteInfo?.android,
  );

  return (
    <div className="app-layout">
      <AppHeader />

      {cloud.demo && (
        <Squircle radius={17} background={colors.lavenderSoft} role="status" style={{ margin: "0 14px 8px", padding: "8px 8px 8px 14px", color: colors.ink, fontSize: 12, lineHeight: 1.6, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ minWidth: 0 }}><strong>Örnek dünya</strong><br />Kayıtlar uydurma, yazdıkların saklanmaz.</span>
          <Button size="sm" onClick={cloud.closeDemo}>Çık</Button>
        </Squircle>
      )}

      {(cloud.offlineWorld || cloud.networkOnline === false) && (
        <Squircle radius={17} background={colors.goldSoft} role="status" style={{ margin: "0 14px 8px", padding: "10px 14px", color: colors.ink, fontSize: 12, lineHeight: 1.6, flexShrink: 0 }}>
          <strong>{cloud.networkOnline === false ? "Çevrimdışısın" : "Dünyan yeniden bağlanıyor"}</strong>
          <div>Değişikliklerin bu telefonda saklanır, bağlantı gelince paylaşılır.</div>
        </Squircle>
      )}

      {!playerQuiet && (updates.hasUpdate || nativeUpdate.hasUpdate) && (
        <div style={{ padding: "0 14px 4px", flexShrink: 0 }}>
          <Squircle
            as="button"
            type="button"
            onClick={() => updates.setDialogOpen(true)}
            radius={radii.md}
            background={colors.primarySoft}
            borderColor={colors.primary}
            borderWidth={1}
            style={{
              width: "100%",
              minHeight: 44,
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
                {updates.hasUpdate ? `Yeni sürüm hazır (v${updates.remoteInfo?.version})` : `Android v${nativeUpdate.latestVersion} hazır`} · Güncelle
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
