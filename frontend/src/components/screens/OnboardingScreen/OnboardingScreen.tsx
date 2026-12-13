import { useState } from "react";
import type { PartnerId } from "@shared/types";
import { getPartners } from "@/utils/partners";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { CoupleArt } from "@/components/atoms/CoupleArt";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

export function OnboardingScreen() {
  const { state, setActivePartner, updatePartnerNames } = useAppStore();
  const partners = getPartners(state);
  const [names, setNames] = useState({
    adil: state.partnerProfiles?.adil.name ?? "",
    sevgi: state.partnerProfiles?.sevgi.name ?? "",
  });
  function enterAs(partner: PartnerId) {
    if (updatePartnerNames(names)) setActivePartner(partner);
  }
  return (
    <main className="onboarding no-scrollbar">
      <div className="onboarding-brand">
        <BrandLogo size={40} interactive />
        <span>
          adse<span className="brand-dot">.</span>
        </span>
      </div>
      <div className="onboarding-art">
        <CoupleArt size={288} />
        <span className="little-tag">sen, ben & bütün güzel şeyler</span>
      </div>
      <div className="onboarding-copy">
        <span className="eyebrow">ADSE · İKİMİZİN DÜNYASI</span>
        <h1>
          İyi ki <span>biz.</span>
        </h1>
        <p>
          Aynı yerde olmasak da aynı hayaldeyiz.
          <br />
          Burası ikimizin küçük dünyası.
        </p>
      </div>
      <div style={{ display: "grid", gap: 12, width: "100%" }}>
        <Input label="Adın" value={names.adil} onChange={(name) => setNames((current) => ({ ...current, adil: name }))} placeholder="İsmini yaz" maxLength={80} />
        <Input label="Sevgilinin adı" value={names.sevgi} onChange={(name) => setNames((current) => ({ ...current, sevgi: name }))} placeholder="Sevgilinin ismini yaz" maxLength={80} />
      </div>
      <div className="profile-choice">
        {(["adil", "sevgi"] as const).map((id) => (
          <Surface
            key={id}
            onClick={() => enterAs(id)}
            background={id === "adil" ? colors.lavenderSoft : colors.roseSoft}
            padding={20}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              textAlign: "center",
            }}
          >
            <Squircle
              as="span"
              radius={radii.control}
              background={id === "adil" ? colors.lavenderSoft : colors.roseSoft}
              className={`profile-avatar ${id}`}
            >
              <span>{Array.from(names[id].trim())[0]?.toLocaleUpperCase("tr-TR") || partners[id].initial}</span>
              <Squircle
                as="span"
                radius={3}
                background={colors.background}
                style={{ position: "absolute", width: 9, height: 9, bottom: 6, right: 6 }}
              />
            </Squircle>
            <span style={{ fontWeight: 800, fontSize: 18, overflowWrap: "anywhere", maxWidth: "100%" }}>
              {names[id].trim() ? `Ben ${names[id].trim()}` : id === "adil" ? "Benim profilim" : "Sevgilimin profili"}
            </span>
            <span className="profile-enter">
              Hadi başlayalım <Icon name="chevron-right" size={15} />
            </span>
          </Surface>
        ))}
      </div>
      <p className="onboarding-foot">
        <Icon name="heart" size={14} /> Sadece bize ait, bir sürü güzel an.
      </p>
    </main>
  );
}
