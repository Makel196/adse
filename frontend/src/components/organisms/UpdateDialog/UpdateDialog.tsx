import { useState } from "react";
import { Badge } from "@/components/atoms/Badge";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { APK_DOWNLOAD_URL, INSTALL_PAGE_URL, buildAndroidOpenLink } from "@/utils/installLinks";
import { getNativeUpdate } from "@/utils/nativeUpdate";

export function UpdateDialog() {
  const { updates, notify } = useAppStore();
  const [showInstallLink, setShowInstallLink] = useState(false);
  const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const nativeAndroid = /ADSEAndroid\//i.test(userAgent);
  const nativePlay = /ADSEDistribution\/Play/i.test(userAgent);
  const androidBrowser = /Android/i.test(userAgent) && !nativeAndroid;
  const {
    currentVersion, checking, applying, hasUpdate, remoteInfo, checkedAt, checkError, applyError,
    dialogOpen, setDialogOpen, checkNow, canInstallPrompt, triggerPwaInstall, isStandalone, isIos,
    nativeSupported, nativeReady, nativePackage, nativeBusy, installNativeUpdate,
  } = updates;
  const nativeUpdate = getNativeUpdate(userAgent, remoteInfo?.android);
  const legacyUpgrade = nativeAndroid && !nativePlay && !nativeSupported && nativeUpdate.hasUpdate;
  const updateAvailable = hasUpdate || !nativePlay && nativeUpdate.hasUpdate;
  const status = nativeSupported ? nativePackage?.status : undefined;
  const resumeInstall = status === "ready" || status === "permission-required";
  const failed = status === "error" || !!checkError || !!applyError;
  const statusLabel = status === "downloading" ? "İndiriliyor"
    : status === "installing" ? "Kurulum onayı"
      : status === "checking" || checking ? "Kontrol ediliyor"
        : resumeInstall || updateAvailable ? "Güncelleme hazır"
          : failed ? "Yeniden deneyebilirsin"
            : nativeSupported && !nativePackage?.latestVersion ? "Kontrole hazır"
              : checkedAt ? "Güncel" : "Henüz kontrol edilmedi";
  const heading = status === "downloading" ? `ADSE${nativePackage?.latestVersion ? ` v${nativePackage.latestVersion}` : ""} indiriliyor`
    : status === "permission-required" ? "Kurulum için Android’in izni gerekiyor"
      : status === "ready" ? "Güncelleme kurulmaya hazır"
        : status === "installing" ? "Android ekranında güncellemeyi onayla"
          : status === "error" ? "Güncelleme tamamlanamadı"
            : status === "checking" || checking ? "Yeni bir sürüm var mı bakıyoruz…"
              : hasUpdate ? `Yeni sürüm bulundu: v${remoteInfo?.version ?? currentVersion}`
                : legacyUpgrade ? `Android için v${nativeUpdate.latestVersion} hazır`
                  : checkError ? "Son sürüm kontrol edilemedi"
                    : status === "current" && nativePackage?.latestVersion ? "Android uygulaman güncel"
                      : nativeSupported ? "Yeni sürümü tek dokunuşla kontrol et"
                        : checkedAt ? "Uygulaman şu an en güncel sürümde" : "Son sürümü birlikte kontrol edelim";
  const description = status === "downloading" ? "İndirme tamamlanınca Android’in kurulum onayı açılacak. Dünyan ve kayıtların korunur."
    : status === "permission-required" ? "Android’in izin ekranında ADSE için kuruluma izin ver. Sonra buradan kuruluma devam edebilirsin."
      : status === "ready" ? "Güncellemeyi yükle düğmesi Android’in kurulum onayını açar."
        : status === "installing" ? "Son onayı Android ekranında sen verirsin. Mevcut ADSE’yi kaldırman gerekmez."
          : status === "error" ? nativePackage?.message || "Bağlantını kontrol edip yeniden dene. Mevcut sürümün korunuyor."
            : checkError && !nativeBusy ? checkError
              : nativeSupported ? "Yeni sürüm varsa burada indirilir ve Android’in kurulum onayı açılır."
                : legacyUpgrade ? "Bu sürümden geçmek için son bir kez yeni ADSE paketini indirip üzerine kur. Sonraki Android güncellemelerini buradan yapabileceksin."
                  : hasUpdate && remoteInfo?.notes ? remoteInfo.notes
                    : "Uygulama açıldığında yeni sürümler kontrol edilir. Bu düğme yeni sürümü bulursa güncelleyip yeniden açar.";

  async function copyInstallLink() {
    try {
      await navigator.clipboard.writeText(INSTALL_PAGE_URL);
      notify("Kurulum bağlantısı kopyalandı.", "success");
    } catch {
      setShowInstallLink(true);
      notify("Bağlantıyı aşağıdaki alandan kopyalayabilirsin.");
    }
  }

  return <BottomSheet open={dialogOpen} title="ADSE hep yanında" onClose={() => setDialogOpen(false)}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <BrandLogo size={52} mode="pulse" />
      <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }}>
        <strong style={{ fontSize: 16, color: colors.ink }}>ADSE v{currentVersion}</strong>
        {nativeAndroid && <span style={{ fontSize: 11, lineHeight: 1.5, color: colors.textSecondary }}>Arayüz: {currentVersion} · Android: {nativeUpdate.installedRuntime ?? "Sürüm okunamadı"}</span>}
        <Badge label={statusLabel} background={failed ? colors.surfaceAlt : updateAvailable || nativeBusy || resumeInstall ? colors.primarySoft : colors.mintSoft}
          color={failed ? colors.textSecondary : updateAvailable || nativeBusy || resumeInstall ? colors.primary : colors.green} />
      </div>
    </div>
    <Surface background={updateAvailable || nativeBusy || resumeInstall ? colors.primarySoft : colors.surfaceAlt} radius={radii.lg} padding={14}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, overflowWrap: "anywhere" }} aria-live="polite">
        <strong style={{ fontSize: 13, color: colors.ink }}>{heading}</strong>
        <span style={{ fontSize: 12, lineHeight: 1.65, color: colors.textSecondary }}>{description}</span>
        {status === "downloading" && <>
          <div role="progressbar" aria-label="ADSE güncellemesi indiriliyor" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={nativePackage?.progress === undefined ? undefined : Math.round(nativePackage.progress)}
            style={{ height: 8, width: "100%", overflow: "hidden", borderRadius: 3, background: colors.surfaceRaised }}>
            <div style={{ height: "100%", width: `${nativePackage?.progress ?? 0}%`, background: colors.primary, transition: "width .2s ease" }} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: colors.primary }}>{nativePackage?.progress === undefined ? "İndirme sürüyor…" : `%${Math.round(nativePackage.progress)}`}</span>
        </>}
        {checkedAt && <span style={{ fontSize: 11, color: colors.muted }}>Son kontrol: {new Date(checkedAt).toLocaleTimeString("tr-TR")}</span>}
      </div>
    </Surface>
    {applyError && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.primary }}>{applyError}</p>}

    {nativePlay ? <Squircle as="a" radius={radii.button} background={colors.primary}
      href="https://play.google.com/store/apps/details?id=app.adse.couple" referrerPolicy="no-referrer"
      style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 48, padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontSize: 14, fontWeight: 800 }}>Play Store’da güncelle</Squircle>
      : resumeInstall ? <Button fullWidth icon="sync" onClick={() => installNativeUpdate()}>
      {status === "permission-required" ? "Kuruluma izin ver ve devam et" : "Güncellemeyi yükle"}
    </Button> : <Button fullWidth icon="sync" loading={!nativeSupported && checking} disabled={applying || nativeBusy || nativeSupported && !nativeReady}
      onClick={() => {
        // The native check is emitted synchronously by this call, before its web await.
        void checkNow(true).then((result) => {
          if (!nativeSupported && result.status === "error") notify(result.error || "Güncelleme kontrol edilemedi.");
          else if (!nativeSupported && !result.hasUpdate && !nativeUpdate.hasUpdate) notify("Uygulaman güncel durumda.");
        });
      }}>
      {status === "downloading" ? "Güncelleme indiriliyor" : status === "installing" ? "Android onayı bekleniyor" : nativeSupported && !nativeReady ? "Uygulama hazırlanıyor" : "Güncellemeyi Kontrol Et"}
    </Button>}

    {legacyUpgrade && <Surface background={colors.goldSoft} radius={radii.card} padding={16}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <strong style={{ fontSize: 13, color: colors.ink }}>Son bir kez Android sürümüne geçelim</strong>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>Bu kurulu sürüm paketi kendi içinde indiremiyor. Yeni ADSE’yi indirip mevcut uygulamanın üzerine kur.</p>
        <Squircle as="a" radius={radii.button} background={colors.primary} href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 48, padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontSize: 14, fontWeight: 800 }}>
          Android v{nativeUpdate.latestVersion} indir
        </Squircle>
      </div>
    </Surface>}

    {nativePlay ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>Google Play’den kurulu ADSE için Play Store’daki Güncelle düğmesini kullan.</p> : <Surface radius={radii.card} padding={16}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {!nativeAndroid && <>
          <Squircle as="a" radius={radii.button} background={colors.primary} href={androidBrowser ? buildAndroidOpenLink() : INSTALL_PAGE_URL} referrerPolicy="no-referrer"
            style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 48, padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontSize: 14, fontWeight: 800 }}>Android’e kur</Squircle>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>Kuruluysa ADSE açılır; kurulu değilse APK indirilir. Dosyayı açıp Android’in kurulum onayını ver.</p>
          <a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", color: colors.primary, fontSize: 12, fontWeight: 700 }}>APK dosyasını doğrudan indir</a>
        </>}
        <Button fullWidth variant="secondary" icon="copy" onClick={() => void copyInstallLink()}>Kurulum bağlantısını kopyala</Button>
        {showInstallLink && <label style={{ display: "flex", flexDirection: "column", gap: 7, fontSize: 12, color: colors.textSecondary }}>
          Kurulum bağlantısı
          <Squircle radius={radii.control} background={colors.surfaceAlt}>
            <input aria-label="Kurulum bağlantısı" value={INSTALL_PAGE_URL} readOnly onFocus={(event) => event.currentTarget.select()}
              style={{ width: "100%", minWidth: 0, minHeight: 48, padding: 12, border: 0, background: "transparent", color: colors.ink, fontSize: 16 }} />
          </Squircle>
        </label>}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name="spark" size={18} />
          <span style={{ fontSize: 12, color: colors.textSecondary }}>{isStandalone ? "ADSE telefonunda kurulu." : "Ana ekrana eklendiğinde tam ekran açılır."}</span>
        </div>
        {canInstallPrompt ? <Button variant="secondary" fullWidth icon="check" onClick={async () => {
          if (await triggerPwaInstall()) notify("ADSE telefonuna kuruldu!", "success");
        }}>Ana Ekrana Kur</Button> : !isStandalone && <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>
          {isIos ? "Safari’de Paylaş → Ana Ekrana Ekle seçeneğini kullan." : "Tarayıcı menüsünden Ana ekrana ekle veya Uygulamayı yükle seçeneğini kullan."}
        </p>}
      </div>
    </Surface>}
  </BottomSheet>;
}
