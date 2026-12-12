import { Badge } from "@/components/atoms/Badge";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useState } from "react";
import { APK_DOWNLOAD_URL, INSTALL_PAGE_URL, buildAndroidOpenLink } from "@/utils/installLinks";
import { getNativeUpdate } from "@/utils/nativeUpdate";

/**
 * Kestrim UpdateDialog tasarımında sürüm kontrolü, güncelleme ve telefona kurulum penceresi.
 * Path: src/components/organisms/UpdateDialog/UpdateDialog.tsx
 */
export function UpdateDialog() {
  const { updates, notify } = useAppStore();
  const [showInstallLink, setShowInstallLink] = useState(false);
  const nativeAndroid = typeof navigator !== "undefined" && /ADSEAndroid\//i.test(navigator.userAgent);
  const androidBrowser = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) && !nativeAndroid;
  async function copyInstallLink() {
    try {
      await navigator.clipboard.writeText(INSTALL_PAGE_URL);
      notify("Kurulum bağlantısı kopyalandı.", "success");
    } catch {
      setShowInstallLink(true);
      notify("Bağlantıyı aşağıdaki alandan kopyalayabilirsin.");
    }
  }
  const {
    currentVersion,
    checking,
    applying,
    hasUpdate,
    remoteInfo,
    checkedAt,
    checkError,
    applyError,
    dialogOpen,
    setDialogOpen,
    checkNow,
    installUpdateNow,
    canInstallPrompt,
    triggerPwaInstall,
    isStandalone,
    isIos,
  } = updates;
  const nativeUpdate = getNativeUpdate(
    typeof navigator !== "undefined" ? navigator.userAgent : "",
    remoteInfo?.android,
  );
  const updateAvailable = hasUpdate || nativeUpdate.hasUpdate;
  const statusLabel = updateAvailable ? "Güncelleme hazır"
    : checking ? "Kontrol ediliyor"
      : checkError ? "Kontrol edilemedi"
        : checkedAt ? "Güncel" : "Henüz kontrol edilmedi";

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
              label={statusLabel}
              background={updateAvailable ? colors.primarySoft : checkError || !checkedAt ? colors.surfaceAlt : colors.mintSoft}
              color={updateAvailable ? colors.primary : checkError || !checkedAt ? colors.textSecondary : colors.green}
            />
          </div>
        </div>
      </div>

      <Surface
        background={updateAvailable ? colors.primarySoft : colors.surfaceAlt}
        radius={radii.lg}
        padding={14}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
            {hasUpdate
              ? `Yeni sürüm bulundu: v${remoteInfo?.version ?? currentVersion}`
              : nativeUpdate.hasUpdate ? `Android için v${nativeUpdate.latestVersion} hazır.`
                : checkError ? "Son sürüm kontrol edilemedi."
                  : checking ? "Yeni bir sürüm var mı bakıyoruz…"
                    : checkedAt ? "Uygulaman şu an en güncel sürümde."
                      : "Son sürümü kontrol ederek başlayalım."}
          </span>
          <span style={{ fontSize: 12, lineHeight: 1.45, color: colors.textSecondary }}>
            {checkError ? checkError
              : hasUpdate && remoteInfo?.notes ? remoteInfo.notes
                : nativeUpdate.hasUpdate ? "Yeni Android paketini indirip mevcut ADSE’nin üzerine kur. Dünyan ve kayıtların korunur."
                  : "Uygulamayı açtığında ve bağlantın geri geldiğinde yeni sürümler kontrol edilir."}
          </span>
          {checkedAt && (
            <span style={{ fontSize: 11, fontWeight: 600, color: colors.muted }}>
              Son başarılı kontrol: {new Date(checkedAt).toLocaleTimeString("tr-TR")}
            </span>
          )}
        </div>
      </Surface>

      {applyError && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.primary }}>{applyError}</p>}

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
              const found = res.hasUpdate || getNativeUpdate(
                typeof navigator !== "undefined" ? navigator.userAgent : "", res.remote?.android,
              ).hasUpdate;
              notify(
                res.status === "error" ? res.error ?? "Sürüm kontrol edilemedi. Yeniden deneyebilirsin."
                  : found ? "Yeni güncelleme bulundu!" : "Uygulaman güncel durumda.",
                res.status === "error" ? "info" : found ? "success" : "info",
              );
            }}
          >
            Güncellemeyi Kontrol Et
          </Button>
        )}
      </div>

      <Surface radius={radii.card} padding={16}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {nativeUpdate.hasUpdate && <>
            <Squircle as="a" radius={22} background={colors.primary} href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 50, padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontSize: 14, fontWeight: 800 }}>
              Android v{nativeUpdate.latestVersion} indir
            </Squircle>
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>
              İndirilen APK’yi açıp güncellemeyi onayla. Mevcut uygulamayı kaldırman gerekmez.
            </p>
          </>}
          {!nativeAndroid && <Squircle
            as="a"
            radius={22}
            background={colors.primary}
            href={androidBrowser ? buildAndroidOpenLink() : INSTALL_PAGE_URL}
            referrerPolicy="no-referrer"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 48, padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontSize: 14, fontWeight: 800 }}
          >
            Android’e kur
          </Squircle>}
          {!nativeAndroid && (
            <>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>
                Kuruluysa ADSE açılır; kurulu değilse APK indirilir. Dosyayı açıp Android’in kurulum onayını ver.
              </p>
              <a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", color: colors.primary, fontSize: 12, fontWeight: 700 }}>
                APK dosyasını doğrudan indir
              </a>
            </>
          )}
          <Button fullWidth variant="secondary" icon="copy" onClick={() => void copyInstallLink()}>
            Kurulum bağlantısını kopyala
          </Button>
          {showInstallLink && (
            <label style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 12, color: colors.textSecondary }}>
              Kurulum bağlantısı
              <Squircle radius={18} borderColor={colors.border} borderWidth={1} background={colors.surface}>
                <input aria-label="Kurulum bağlantısı" value={INSTALL_PAGE_URL} readOnly onFocus={(event) => event.currentTarget.select()} style={{ width: "100%", minWidth: 0, minHeight: 48, padding: 12, border: 0, background: "transparent", color: colors.ink, fontSize: 16 }} />
              </Squircle>
            </label>
          )}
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
                ADSE telefonunda kurulu. Açıkken ve bağlantın olduğunda yeni sürümler kontrol edilir.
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
