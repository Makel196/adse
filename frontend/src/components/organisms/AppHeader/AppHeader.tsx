import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { PartnerSwitch } from "@/components/molecules/PartnerSwitch";
import { SyncStatusChip } from "@/components/molecules/SyncStatusChip";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

/**
 * Sabit üst uygulama barı: ADSE logosu, partner seçici, online eşitleme ve sürüm/kurulum butonu.
 * Path: src/components/organisms/AppHeader/AppHeader.tsx
 */
export function AppHeader() {
  const {
    activePartner,
    setActivePartner,
    syncStatus,
    setSyncSheetOpen,
    updates,
  } = useAppStore();

  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
        padding: "calc(10px + var(--safe-top)) 14px 8px",
        background: colors.background,
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <BrandLogo size={34} mode="pulse" />
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
          <span
            style={{
              fontSize: 17,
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

      <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
        <PartnerSwitch
          activePartner={activePartner ?? "adil"}
          onSelect={setActivePartner}
        />
        <SyncStatusChip
          status={syncStatus}
          onClick={() => setSyncSheetOpen(true)}
        />
        <Squircle
          as="button"
          onClick={() => updates.setDialogOpen(true)}
          aria-label="Uygulama Sürümü ve Kurulum"
          radius={radii.md}
          background={colors.surface}
          borderColor={updates.hasUpdate ? colors.primary : colors.border}
          borderWidth={1}
          style={{
            width: 32,
            height: 32,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          <Icon
            name="settings"
            size={17}
            animate={updates.hasUpdate ? "loop" : "none"}
          />
          {updates.hasUpdate && (
            <span
              style={{
                position: "absolute",
                top: 3,
                right: 3,
                width: 7,
                height: 7,
                borderRadius: "999px",
                background: colors.coral,
              }}
            />
          )}
        </Squircle>
      </div>
    </header>
  );
}
