import { BrandLogo } from "@/components/atoms/BrandLogo";
import { PartnerSwitch } from "@/components/molecules/PartnerSwitch";
import { SyncStatusChip } from "@/components/molecules/SyncStatusChip";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

/**
 * Sabit üst uygulama barı: ADSE logosu, partner seçici ve online eşitleme çipi.
 * Path: src/components/organisms/AppHeader/AppHeader.tsx
 */
export function AppHeader() {
  const {
    activePartner,
    setActivePartner,
    syncStatus,
    setSyncSheetOpen,
  } = useAppStore();

  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        padding: "calc(12px + var(--safe-top)) 16px 8px",
        background: colors.background,
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <BrandLogo size={36} />
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
          <span
            style={{
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: "-0.9px",
              color: colors.brandInk,
            }}
          >
            ADSE
          </span>
          <span style={{ fontSize: 10, fontWeight: 700, color: colors.textSecondary }}>
            Adil &amp; Sevgi
          </span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <PartnerSwitch
          activePartner={activePartner ?? "adil"}
          onSelect={setActivePartner}
        />
        <SyncStatusChip
          status={syncStatus}
          onClick={() => setSyncSheetOpen(true)}
        />
      </div>
    </header>
  );
}
