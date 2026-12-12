import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { IntroBackdrop } from "./IntroBackdrop";
import type { SplashScreenProps } from "./SplashScreen.types";

/**
 * Kestrim açılış sahnesi kalitesinde Adil & Sevgi Splash Screen.
 * Path: src/components/organisms/SplashScreen/SplashScreen.tsx
 */
export function SplashScreen({ onDone }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setExiting(true), 1750);
    const doneTimer = window.setTimeout(onDone, 2100);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      onClick={() => {
        setExiting(true);
        window.setTimeout(onDone, 220);
      }}
      role="status"
      aria-label="ADSE yükleniyor"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 110,
        background: colors.background,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 18,
        cursor: "pointer",
        opacity: exiting ? 0 : 1,
        transform: exiting ? "scale(1.02)" : "scale(1)",
        transition: "opacity 320ms ease, transform 320ms ease",
      }}
    >
      <div
        style={{
          position: "relative",
          width: 312,
          height: 312,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <IntroBackdrop size={312} />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <BrandLogo size={136} mode="intro" />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 6,
          textAlign: "center",
        }}
      >
        <span
          style={{
            fontSize: 32,
            fontWeight: 800,
            letterSpacing: "-1.4px",
            color: colors.brandInk,
          }}
        >
          ADSE
        </span>
        <Squircle
          radius={radii.xs}
          background={colors.mintSoft}
          style={{ padding: "5px 12px" }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: colors.secondary,
            }}
          >
            Adil &amp; Sevgi · Bizim Küçük Dünyamız
          </span>
        </Squircle>
      </div>

      <div
        style={{
          width: 148,
          height: 5,
          borderRadius: 999,
          background: colors.surfaceAlt,
          overflow: "hidden",
          marginTop: 4,
        }}
      >
        <div
          className="splash-progress-fill"
          style={{
            height: "100%",
            borderRadius: 999,
            background: `linear-gradient(90deg, ${colors.blue} 0%, ${colors.rose} 100%)`,
          }}
        />
      </div>
    </div>
  );
}
