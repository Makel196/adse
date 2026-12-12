import { Badge } from "@/components/atoms/Badge";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

/**
 * Kestrim UpdateDialog tasarımında sürüm kontrolü, güncelleme ve telefona kurulum penceresi.
 * Path: src/components/organisms/UpdateDialog/UpdateDialog.tsx
 */
export function UpdateDialog() {
  const { updates, notify } = useAppStore();
  const {
    currentVersion,
    checking,
    applying,
    hasUpdate,
    remoteInfo,
    checkedAt,
    dialogOpen,
    setDialogOpen,
    checkNow,
    installUpdateNow,
    canInstallPrompt,
    triggerPwaInstall,
    isStandalone,
    isIos,
  } = updates;

  return (
    <BottomSheet
      open={dialogOpen}
      title="ADSE hep yanında"
      onClose={() => setDialogOpen(false)}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <BrandLogo size={52} mode="pulse" />
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
              ADSE v{currentVersion}
            </span>
            <Badge
              label={hasUpdate ? "Güncelleme Hazır" : "Güncel"}
              background={hasUpdate ? colors.primarySoft : colors.mintSoft}
              color={hasUpdate ? colors.primary : colors.green}
            />
          </div>
        </div>
      </div>

      <Surface
        background={hasUpdate ? colors.primarySoft : colors.surfaceAlt}
        radius={radii.lg}
        padding={14}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
            {hasUpdate
              ? `Yeni sürüm bulundu: v${remoteInfo?.version ?? currentVersion}`
              : "Uygulaman şu an en güncel sürümde."}
          </span>
          <span style={{ fontSize: 12, lineHeight: 1.45, color: colors.textSecondary }}>
            {hasUpdate && remoteInfo?.notes
              ? remoteInfo.notes
              : "Yeni bir sürüm çıktığında sana haber veririz. Güzel anların her zaman yanında."}
          </span>
          {checkedAt && (
            <span style={{ fontSize: 11, fontWeight: 600, color: colors.muted }}>
              Son kontrol: {new Date(checkedAt).toLocaleTimeString("tr-TR")}
            </span>
          )}
        </div>
      </Surface>

      <div style={{ display: "flex", gap: 8 }}>
        {hasUpdate ? (
          <Button
            variant="primary"
            fullWidth
            icon="sync"
            loading={applying}
            onClick={() => void installUpdateNow()}
          >
            Şimdi Güncelle ve Yeniden Aç
          </Button>
        ) : (
          <Button
            variant="primary"
            fullWidth
            icon="sync"
            loading={checking}
            onClick={async () => {
              const res = await checkNow();
              notify(
                res.hasUpdate
                  ? "Yeni güncelleme bulundu!"
                  : "Uygulaman güncel durumda.",
                res.hasUpdate ? "success" : "info",
              );
            }}
          >
            Güncellemeyi Kontrol Et
          </Button>
        )}
      </div>

      <Surface radius={radii.card} padding={16}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <a
            href="https://github.com/Makel196/adse/releases/latest/download/ADSE.apk"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 48, padding: "12px 16px", borderRadius: 22, background: colors.primary, color: "white", textDecoration: "none", fontSize: 14, fontWeight: 800 }}
          >
            Android kurulum dosyasını indir
          </a>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Squircle
              radius={radii.sm}
              background={colors.coralSoft}
              style={{ width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="spark" size={18} />
            </Squircle>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}>
                Telefona Uygulama Olarak Kur
              </span>
              <span style={{ fontSize: 11, color: colors.textSecondary }}>
                {isStandalone
                  ? "Şu anda kurulu uygulama modunda çalışıyor ✓"
                  : "Ana ekrana eklendiğinde tam ekran uygulama gibi açılır"}
              </span>
            </div>
          </div>

          {canInstallPrompt ? (
            <Button
              variant="secondary"
              fullWidth
              icon="check"
              onClick={async () => {
                const ok = await triggerPwaInstall();
                if (ok) notify("ADSE telefonuna kuruldu!", "success");
              }}
            >
              Ana Ekrana Tek Tıkla Kur
            </Button>
          ) : isStandalone ? (
            <Squircle radius={radii.md} background={colors.mintSoft} style={{ padding: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: colors.green }}>
                ADSE telefonunda uygulama olarak kurulu. Yeni güncellemeler otomatik algılanır.
              </span>
            </Squircle>
          ) : isIos ? (
            <Squircle radius={radii.md} background={colors.surfaceAlt} style={{ padding: 12 }}>
              <span style={{ fontSize: 12, lineHeight: 1.5, color: colors.ink }}>
                <strong>iPhone (Safari):</strong> Alt menüden <strong>Paylaş</strong> simgesine
                dokunun ve <strong>&ldquo;Ana Ekrana Ekle&rdquo;</strong> seçeneğini seçin.
              </span>
            </Squircle>
          ) : (
            <Squircle radius={radii.md} background={colors.surfaceAlt} style={{ padding: 12 }}>
              <span style={{ fontSize: 12, lineHeight: 1.5, color: colors.ink }}>
                <strong>Android / Mobil Tarayıcı:</strong> Tarayıcı menüsünden (⋮)
                <strong> &ldquo;Ana ekrana ekle / Uygulamayı yükle&rdquo;</strong> seçeneğine
                dokunun.
              </span>
            </Squircle>
          )}
        </div>
      </Surface>
    </BottomSheet>
  );
}
