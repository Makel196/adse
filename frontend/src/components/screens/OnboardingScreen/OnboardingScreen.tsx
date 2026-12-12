import { PARTNERS } from "@shared/constants";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { isSyncConfigured } from "@/services";

/**
 * İlk açılışta Adil veya Sevgi profilini seçme ekranı.
 * Path: src/components/screens/OnboardingScreen/OnboardingScreen.tsx
 */
export function OnboardingScreen() {
  const { setActivePartner, syncConfig, setSyncSheetOpen, updates } = useAppStore();
  const connected = isSyncConfigured(syncConfig);

  return (
    <div className="app-phone-shell">
      <div
        className="app-scroll-area no-scrollbar"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          minHeight: "100%",
          gap: 22,
          paddingTop: "calc(24px + var(--safe-top))",
          paddingBottom: "calc(24px + var(--safe-bottom))",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 12,
          }}
        >
          <BrandLogo size={88} animated />

          <Squircle
            radius={radii.xs}
            background={colors.mintSoft}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 12px",
            }}
          >
            <Icon name="heart" size={14} />
            <span style={{ fontSize: 11, fontWeight: 800, color: colors.secondary }}>
              ADİL &amp; SEVGİ ORTAK DÜNYASI
            </span>
          </Squircle>

          <h1
            style={{
              margin: 0,
              fontSize: 30,
              lineHeight: 1.15,
              fontWeight: 800,
              letterSpacing: "-1.2px",
              color: colors.ink,
            }}
          >
            Hoş geldiniz!
            <br />
            Bugün kim giriş yapıyor?
          </h1>

          <p
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.5,
              color: colors.textSecondary,
              maxWidth: 300,
            }}
          >
            Kendi telefonundan profilini seç; filmleriniz, kumbaranız, yarışlarınız ve
            tüm anılarınız her zaman elinizin altında olsun.
          </p>
        </div>

        {connected && (
          <Squircle
            radius={radii.md}
            background={colors.mintSoft}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              padding: "10px 14px",
            }}
          >
            <Icon name="check" size={18} />
            <span style={{ fontSize: 12, fontWeight: 700, color: colors.green }}>
              Ortak online oda bağlantısı aktif!
            </span>
          </Squircle>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          {(["adil", "sevgi"] as const).map((id) => {
            const info = PARTNERS[id];
            return (
              <Surface
                key={id}
                onClick={() => setActivePartner(id)}
                radius={radii.card}
                background={colors.surface}
                padding={20}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  gap: 12,
                }}
              >
                <Squircle
                  radius={radii.lg}
                  background={info.soft}
                  style={{
                    width: 64,
                    height: 64,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 26,
                    fontWeight: 800,
                    color: info.accent,
                  }}
                >
                  {info.initial}
                </Squircle>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 18, fontWeight: 800, color: colors.ink }}>
                    {info.name}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: colors.textSecondary }}>
                    Ben {info.name}&apos;yim
                  </span>
                </div>
              </Surface>
            );
          })}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <button
            type="button"
            onClick={() => setSyncSheetOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              fontSize: 12,
              fontWeight: 700,
              color: colors.primary,
              padding: 8,
            }}
          >
            <Icon name="cloud" size={18} />
            <span>İki Telefonu Online Eşitleme Ayarları</span>
          </button>

          <button
            type="button"
            onClick={() => updates.setDialogOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              fontSize: 12,
              fontWeight: 700,
              color: colors.secondary,
              padding: 6,
            }}
          >
            <Icon name="spark" size={16} />
            <span>Telefona Uygulama Olarak Kur</span>
          </button>
        </div>
      </div>
    </div>
  );
}
