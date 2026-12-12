import { useState } from "react";
import { getPartners } from "@/utils/partners";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

export function AppHeader() {
  const { state, activePartner, setActivePartner, setSyncSheetOpen } = useAppStore();
  const [profilesOpen, setProfilesOpen] = useState(false);
  const me = activePartner ?? "adil";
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
          <Squircle
            as="button"
            radius={16}
            background={me === "adil" ? colors.lavenderSoft : colors.roseSoft}
            className={`header-avatar ${me}`}
            aria-label="Profil seç"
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
        title="Profilini seç"
        onClose={() => setProfilesOpen(false)}
      >
        {(["adil", "sevgi"] as const).map((id) => (
          <Surface
            key={id}
            padding={18}
            background={id === me ? colors.primarySoft : colors.surfaceAlt}
            onClick={() => {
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
              <strong style={{ minWidth: 0, flex: 1, overflowWrap: "anywhere" }}>{partners[id].name}</strong>
              {id === me && <Icon name="check" size={20} />}
            </span>
          </Surface>
        ))}
      </BottomSheet>
    </>
  );
}
