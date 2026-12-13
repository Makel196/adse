import { useEffect, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { GOOGLE_HOME_MIRROR_HELP_URL, GOOGLE_HOME_PLAY_URL, openDisplayMirror, supportsDisplayMirrorBridge, type DisplayMirrorTarget } from "@/services/displayService";
import { APK_DOWNLOAD_URL } from "@/utils/installLinks";

interface DisplayCastSheetProps {
  open: boolean;
  onClose(): void;
}

export function DisplayCastSheet({ open, onClose }: DisplayCastSheetProps) {
  const [error, setError] = useState<string | null>(null);
  const supported = supportsDisplayMirrorBridge();
  const nativeAndroid = typeof navigator !== "undefined" && /\bADSEAndroid\//i.test(navigator.userAgent);
  useEffect(() => { if (open) setError(null); }, [open]);

  function launch(target: DisplayMirrorTarget) {
    if (openDisplayMirror(target)) onClose();
    else setError("Yansıtma ekranı açılamadı. Yeniden dene veya telefonunun hızlı ayarlarındaki ekran yansıtma seçeneğini kullan.");
  }

  return <BottomSheet open={open} title="TV’ye yansıt" onClose={onClose}>
    <Surface background={colors.lavenderSoft} padding={18}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Squircle as="span" radius={radii.control} background={colors.surfaceRaised}
          style={{ width: 48, height: 48, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon name="play-video" size={28} />
        </Squircle>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: "block", fontSize: 16, lineHeight: 1.5 }}>Küçük ekran, büyük keyif</strong>
          <span style={{ fontSize: 11, color: colors.textSecondary, lineHeight: 1.7 }}>Android TV · Google TV · Chromecast</span>
        </div>
      </div>
      <p style={{ margin: "12px 0 0", fontSize: 13, lineHeight: 1.8, color: colors.textSecondary }}>
        Telefonunun ekranını TV’ye yansıtabilirsin. Telefonun ve TV’n aynı Wi-Fi ağına bağlı olsun.
      </p>
    </Surface>
    <div style={{ fontSize: 13, lineHeight: 1.8, color: colors.ink }}>
      <strong>Önce TV’ye bağlan, sonra filmi aç.</strong>
      <ol style={{ margin: "8px 0 0", paddingLeft: 22 }}>
        <li>Google Home’da TV’ni seçip ekran yansıtmayı başlat.</li>
        <li>Telefonun sorarsa yansıtma iznini onayla; uygulama seçimi çıkarsa ADSE’yi seç.</li>
        <li>ADSE’ye dön ve birlikte izleyeceğiniz videoyu aç.</li>
      </ol>
    </div>
    {supported ? <>
      <Button fullWidth icon="home" onClick={() => launch("google-home")}>Google Home’u aç</Button>
      <Button fullWidth variant="secondary" icon="settings" onClick={() => launch("cast-settings")}>Yansıtma ayarlarını aç</Button>
    </> : <>
      {nativeAndroid && <Surface background={colors.goldSoft} padding={14}>
        <p style={{ margin: "0 0 8px", fontSize: 12, lineHeight: 1.7, color: colors.ink }}>Yansıtma kısayolları için ADSE’nin Android uygulamasını güncelle.</p>
        <a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ color: colors.primary, fontWeight: 800, fontSize: 13, minHeight: 44, display: "inline-flex", alignItems: "center" }}>Android uygulamasını güncelle</a>
      </Surface>}
      <Squircle as="a" href={GOOGLE_HOME_PLAY_URL} target={nativeAndroid ? "_self" : "_blank"} rel="noopener noreferrer" referrerPolicy="no-referrer"
        radius={radii.button} background={colors.primary}
        style={{ display: "flex", minHeight: 48, justifyContent: "center", alignItems: "center", gap: 8, padding: "12px 16px", color: colors.onPrimary, fontWeight: 800, textDecoration: "none", fontSize: 13 }}>
        <Icon name="home" size={20} /> Google Home’u edin
      </Squircle>
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>Android’de Google Home’u açabilir veya hızlı ayarlardan ekran yansıtmayı seçebilirsin.</p>
    </>}
    {error && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.danger }}>{error}</p>}
    <a href={GOOGLE_HOME_MIRROR_HELP_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
      style={{ color: colors.primary, fontSize: 12, minHeight: 44, display: "inline-flex", alignItems: "center" }}>Google’ın ekran yansıtma rehberi</a>
  </BottomSheet>;
}
