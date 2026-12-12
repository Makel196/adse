import { PARTNERS } from "@shared/constants";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { CoupleArt } from "@/components/atoms/CoupleArt";
import { Icon } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

export function OnboardingScreen() {
  const { setActivePartner } = useAppStore();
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
        <span className="eyebrow">ADİL & SEVGİ</span>
        <h1>
          İyi ki <span>biz.</span>
        </h1>
        <p>
          Aynı yerde olmasak da aynı hayaldeyiz.
          <br />
          Burası ikimizin küçük dünyası.
        </p>
      </div>
      <div className="profile-choice">
        {(["adil", "sevgi"] as const).map((id) => (
          <Surface
            key={id}
            onClick={() => setActivePartner(id)}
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
              radius={22}
              background={id === "adil" ? colors.lavenderSoft : colors.roseSoft}
              className={`profile-avatar ${id}`}
            >
              <span>{PARTNERS[id].initial}</span>
              <Squircle
                as="span"
                radius={3}
                background={colors.background}
                style={{ position: "absolute", width: 9, height: 9, bottom: 6, right: 6 }}
              />
            </Squircle>
            <span style={{ fontWeight: 800, fontSize: 18 }}>
              Ben {PARTNERS[id].name}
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
