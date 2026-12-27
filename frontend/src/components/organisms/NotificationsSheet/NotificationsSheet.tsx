import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Button } from "@/components/atoms/Button";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { getPartners } from "@/utils/partners";
import { notificationHeading } from "@/utils/notifications";
import { useState } from "react";
import { isPlayEdition, PLAY_STORE_URL } from "@/services/nativePlayerRuntime";
import { APK_DOWNLOAD_URL } from "@/utils/installLinks";
import { WatchInvitePrompt } from "@/components/organisms/WatchInvitePrompt/WatchInvitePrompt";

const icons: Record<string, IconName> = {
  movies: "film", savings: "piggy", games: "trophy", places: "map-pin", foods: "utensils",
  activities: "spark", dates: "calendar", notes: "heart", music: "music", poetry: "note",
  profiles: "user", moods: "heart", relationship: "calendar", release: "gift", watch: "film",
};

export function NotificationsSheet() {
  const { state, activePartner, notifications, openNotification } = useAppStore();
  const [permissionBusy, setPermissionBusy] = useState(false);
  if (!notifications) return null;
  const partners = getPartners(state);
  const names = { adil: partners.adil.name, sevgi: partners.sevgi.name };
  const nativeParts = /\bADSEAndroid\/(\d+(?:\.\d+)*)(?=[\s;()]|$)/i.exec(typeof navigator === "undefined" ? "" : navigator.userAgent)?.[1].split(".").map(Number);
  const playEdition = typeof navigator !== "undefined" && isPlayEdition(navigator.userAgent);
  const canOpenSettings = !!nativeParts?.every(Number.isSafeInteger) && (nativeParts[0] > 2 || nativeParts[0] === 2 && (nativeParts[1] ?? 0) >= 8);
  const legacyDenied = notifications.pushStatus === "denied" && !canOpenSettings;
  const pushText = notifications.pushStatus === "enabled" ? "Telefon bildirimlerin açık."
    : legacyDenied ? "Bildirim izni kapalı. Telefonunda Ayarlar → Uygulamalar → ADSE → Bildirimler yolundan izin ver. Güncel Android paketinde bu ekranı buradan açabilirsin."
      : notifications.pushStatus === "denied" ? "Bildirim izni kapalı. Android ayarlarını açıp ADSE bildirimlerine izin ver."
      : notifications.pushStatus === "unavailable" ? "Telefon bildirimleri için güncel Android kurulumu gerekiyor."
        : notifications.pushStatus === "setup-pending" ? "Telefon bildirimleri henüz hazır değil."
          : notifications.pushStatus === "error" ? "Telefon bildirimleri bağlanamadı. Yeniden deneyebilirsin."
            : notifications.pushStatus === "registering" || notifications.pushStatus === "checking" ? "Telefon bildirimleri kontrol ediliyor…"
              : "ADSE kapalıyken de dünyanızdan haber al.";
  const allowEnable = !legacyDenied && ["permission-required", "denied", "error"].includes(notifications.pushStatus);

  return <><BottomSheet open={notifications.open} title="Dünyamızdan haberler" onClose={() => notifications.setOpen(false)}>
    <Surface background={colors.goldSoft} padding={16}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Icon name="bell" size={28} />
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: "block", color: colors.ink, fontSize: 14 }}>İki kalbe de haber var</strong>
            <p style={{ margin: "5px 0 0", fontSize: 12, lineHeight: 1.6, color: colors.textSecondary }}>{pushText}</p>
          </div>
        </div>
        {allowEnable && <Button fullWidth icon="bell" loading={permissionBusy} onClick={() => {
          setPermissionBusy(true);
          // Call immediately inside the click so the native permission prompt owns the gesture.
          void notifications.enablePush().finally(() => setPermissionBusy(false));
        }}>{notifications.pushStatus === "denied" ? "Android ayarlarını aç" : "Telefon bildirimlerini aç"}</Button>}
        {(notifications.pushStatus === "unavailable" || legacyDenied) && <Squircle as="a" radius={radii.button} background={colors.primary}
          href={playEdition ? PLAY_STORE_URL : APK_DOWNLOAD_URL} referrerPolicy="no-referrer"
          style={{ minHeight: 48, display: "flex", alignItems: "center", justifyContent: "center", padding: "12px 16px", color: colors.onPrimary, textDecoration: "none", fontWeight: 700, fontSize: 13 }}>
          {playEdition ? "Google Play’de güncelle" : "Güncel Android sürümünü indir"}
        </Squircle>}
      </div>
    </Surface>

    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 12, color: colors.textSecondary }}>
        {notifications.unreadCount ? `${notifications.unreadCount} okunmamış haber` : "Bütün haberler burada"}
      </span>
      {!!notifications.unreadCount && <Button variant="ghost" size="sm" icon="check" onClick={() => void notifications.markAllRead()}>Hepsini oku</Button>}
    </div>
    {(notifications.error || notifications.pushError) && <Surface background={colors.surfaceAlt} padding={12}>
      <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.textSecondary }}>{notifications.error || notifications.pushError}</p>
      <Button variant="ghost" size="sm" icon="sync" loading={notifications.loading} onClick={() => void notifications.refresh()}>Yeniden dene</Button>
    </Surface>}
    {!notifications.items.length && !notifications.error && <div style={{ padding: "26px 12px", textAlign: "center", color: colors.textSecondary }}>
      <Icon name="bell" size={46} />
      <h3 style={{ fontSize: 16, color: colors.ink, margin: "15px 0 8px" }}>{notifications.loading ? "Haberler geliyor…" : "İlk güzel haberi bekliyoruz"}</h3>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7 }}>Eklediğiniz filmler, notlar, şarkılar ve ADSE'nin yenilikleri burada birikecek.</p>
    </div>}
    {notifications.items.map((item) => <Squircle as="button" key={item.id} radius={radii.card}
      background={item.read ? colors.surfaceAlt : item.kind === "release" ? colors.lavenderSoft : colors.roseSoft}
      aria-label={`${item.read ? "" : "Okunmamış: "}${notificationHeading(item, names)}. ${item.body}`}
      onClick={() => openNotification(item)}
      style={{ display: "flex", alignItems: "flex-start", gap: 11, padding: 15, width: "100%", minWidth: 0, textAlign: "left" }}>
      <Squircle as="span" radius={12} background={colors.surfaceRaised} style={{ width: 40, height: 42, flexShrink: 0, display: "grid", placeItems: "center" }}>
        <Icon name={icons[item.category] ?? "bell"} size={24} />
      </Squircle>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6, overflowWrap: "anywhere" }}>
        <strong style={{ fontSize: 13, lineHeight: 1.5, color: colors.ink }}>{notificationHeading(item, names)}</strong>
        {item.body && <span style={{ fontSize: 12, lineHeight: 1.65, color: colors.textSecondary }}>{item.body}</span>}
        <span style={{ fontSize: 10, lineHeight: 1.5, color: colors.muted }}>
          {item.actor ? `${item.actor === activePartner ? "Sen" : partners[item.actor].name} · ` : "ADSE · "}
          {new Date(item.createdAt).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      </span>
      {!item.read && <Squircle as="span" aria-hidden="true" radius={2} background={colors.primary}
        style={{ width: 6, height: 6, marginTop: 6, flexShrink: 0 }} />}
    </Squircle>)}
  </BottomSheet><WatchInvitePrompt /></>;
}
