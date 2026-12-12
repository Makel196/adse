import { PARTNERS } from "@shared/constants";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { TransitionSplashProps } from "./TransitionSplash.types";

/**
 * Profil girişi, güncelleme uygulama ve oda eşitleme ara geçiş ekranı.
 * Path: src/components/organisms/TransitionSplash/TransitionSplash.tsx
 */
export function TransitionSplash({
  visible,
  variant,
  partner = "adil",
  subtitle,
}: TransitionSplashProps) {
  if (!visible) return null;

  const partnerInfo = PARTNERS[partner];
  const title =
    variant === "welcome"
      ? `Hoş geldin ${partnerInfo.name}!`
      : variant === "updating"
        ? "ADSE Güncelleniyor..."
        : "Ortak Odanız Eşitleniyor...";

  const desc =
    subtitle ??
    (variant === "welcome"
      ? "Listeleriniz, kumbaranız ve anılarınız senin için hazırlanıyor."
      : variant === "updating"
        ? "Yeni özellikler ve taze sürüm yükleniyor, birkaç saniye sürer."
        : "İki telefon arasındaki veriler birleştiriliyor.");

  const badgeBg =
    variant === "welcome"
      ? (partner === "adil" ? colors.lavenderSoft : colors.roseSoft)
      : variant === "updating"
        ? colors.primarySoft
        : colors.mintSoft;

  const badgeIcon =
    variant === "welcome"
      ? "heart"
      : variant === "updating"
        ? "spark"
        : "sync";

  return (
    <div
      className="anim-pop"
      role="status"
      aria-live="polite"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 105,
        background: colors.background,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        textAlign: "center",
        gap: 18,
      }}
    >
      <div style={{ position: "relative" }}>
        <BrandLogo size={108} mode="intro" />
        <Squircle
          radius={radii.md}
          background={badgeBg}
          style={{
            position: "absolute",
            right: -10,
            bottom: -8,
            width: 42,
            height: 42,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <Icon name={badgeIcon} size={24} animate="loop" />
        </Squircle>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 280 }}>
        <h2
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "-0.8px",
            color: colors.ink,
          }}
        >
          {title}
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: 13,
            lineHeight: 1.5,
            fontWeight: 500,
            color: colors.textSecondary,
          }}
        >
          {desc}
        </p>
      </div>

      <div
        style={{
          width: 120,
          height: 5,
          borderRadius: 999,
          background: colors.surfaceAlt,
          overflow: "hidden",
        }}
      >
        <div
          className="splash-progress-fill"
          style={{
            height: "100%",
            borderRadius: 999,
            background: variant === "welcome" && partner === "adil" ? colors.blue : colors.primary,
          }}
        />
      </div>
    </div>
  );
}
