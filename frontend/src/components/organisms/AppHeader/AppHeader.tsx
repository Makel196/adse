import { useState } from "react";
import { getPartners } from "@/utils/partners";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { PresenceBadge } from "@/components/molecules/PresenceBadge";

export function AppHeader() {
  const { state, activePartner, setActivePartner, setSyncSheetOpen, notifications } = useAppStore();
  const { room, offlineWorld } = useCloudAccount();
  const [profilesOpen, setProfilesOpen] = useState(false);
  const devicePartner = room?.partner ?? offlineWorld?.partner;
  const me = devicePartner ?? activePartner ?? "adil";
  const partners = getPartners(state);
  return (
    <>
      <header className="app-header">
        <div className="header-brand">
          <BrandLogo size={42} interactive />
          <div>
            <span className="brand-word">
              adse<span className="brand-dot">.</span>
            </span>
            <span className="brand-caption">ikimizin küçük dünyası</span>
          </div>
        </div>
        <div className="header-actions">
          <Squircle as="button" radius={16} background={colors.surface} className="icon-button"
            aria-label={`Bildirimler${notifications?.unreadCount ? `, ${notifications.unreadCount} okunmamış` : ""}`}
            onClick={() => notifications?.setOpen(true)} style={{ position: "relative" }}>
            <Icon name="bell" size={23} trigger={notifications?.unreadCount} />
            {!!notifications?.unreadCount && <Squircle as="span" radius={5} background={colors.primary} aria-hidden="true"
              style={{ position: "absolute", top: 1, right: 0, minWidth: 17, height: 17, padding: "0 3px", display: "grid", placeItems: "center", color: colors.onPrimary, fontSize: 9, fontWeight: 800 }}>{notifications.unreadCount > 99 ? "99+" : notifications.unreadCount}</Squircle>}
          </Squircle>
          <Squircle
            as="button"
            radius={16}
            background={me === "adil" ? colors.lavenderSoft : colors.roseSoft}
            className={`header-avatar ${me}`}
            aria-label={devicePartner ? "Profillerimiz" : "Profil seç"}
            onClick={() => setProfilesOpen(true)}
          >
            {partners[me].initial}
          </Squircle>
          <Squircle
            as="button"
            radius={16}
            background={colors.surface}
            className="icon-button"
            aria-label="Ayarlar"
            onClick={() => setSyncSheetOpen(true)}
          >
            <Icon name="settings" size={22} />
          </Squircle>
        </div>
      </header>
      <BottomSheet
        open={profilesOpen}
        title={devicePartner ? "Profillerimiz" : "Profilini seç"}
        onClose={() => setProfilesOpen(false)}
      >
        {(["adil", "sevgi"] as const).map((id) => (
          <Surface
            key={id}
            padding={18}
            background={id === me ? colors.primarySoft : colors.surfaceAlt}
            onClick={devicePartner ? undefined : () => {
              setActivePartner(id);
              setProfilesOpen(false);
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Squircle
                as="span"
                radius={16}
                background={id === "adil" ? colors.lavenderSoft : colors.roseSoft}
                className={`header-avatar ${id}`}
              >
                {partners[id].initial}
              </Squircle>
              <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 5 }}>
                <strong style={{ overflowWrap: "anywhere" }}>
                  {partners[id].name}{devicePartner === id && " · sen"}
                </strong>
                {devicePartner && (room && id !== me && room.members.length < 2
                  ? <span style={{ color: colors.textSecondary, fontSize: 12 }}>Davet bekleniyor</span>
                  : <PresenceBadge partner={id} />)}
              </span>
              {id === me && <Icon name="check" size={20} />}
            </span>
          </Surface>
        ))}
      </BottomSheet>
    </>
  );
}
