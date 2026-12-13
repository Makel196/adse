import { SceneTile } from "@/components/atoms/SceneTile";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import "@/styles/transition-scenes.css";
import type { TransitionSplashProps } from "./TransitionSplash.types";

const HEART = "M0 6C-5-1-16 1-16 9C-16 17 0 27 0 27S16 17 16 9C16 1 5-1 0 6Z";

function WelcomeScene() {
  return <>
    <circle cx="160" cy="160" r="128" fill="var(--rose-soft)" />
    <circle className="transition-welcome-halo" cx="160" cy="160" r="103" fill="var(--lavender-soft)" />
    <g transform="translate(62 86)"><g className="transition-love-left"><path d={HEART} fill="var(--lavender)" /></g></g>
    <g transform="translate(258 87)"><g className="transition-love-right"><path d={HEART} fill="var(--rose)" /></g></g>
    <g transform="translate(70 238)"><g className="transition-love-bubble"><path d={HEART} fill="var(--rose)" /></g></g>
    <g transform="translate(254 230) scale(.65)"><g className="transition-love-bubble transition-love-bubble--later"><path d={HEART} fill="var(--lavender)" /></g></g>
    <circle className="transition-love-dot" cx="120" cy="35" r="5" fill="var(--gold)" />
    <circle className="transition-love-dot transition-love-dot--later" cx="217" cy="283" r="5" fill="var(--mint)" />
  </>;
}

function UpdatingScene() {
  return <>
    <circle cx="160" cy="160" r="128" fill="var(--lavender-soft)" />
    <g transform="translate(43 49)"><g className="transition-build-piece transition-build-piece--one">
      <SceneTile width={48} height={48} fill="var(--card-rose)" />
      <g transform="translate(24 12) scale(.65)"><path d={HEART} fill="var(--rose)" /></g>
    </g></g>
    <g transform="translate(231 55)"><g className="transition-build-piece transition-build-piece--two">
      <SceneTile width={46} height={46} fill="var(--card-gold)" />
      <path d="M23 9C25 18 28 21 37 23C28 25 25 28 23 37C21 28 18 25 9 23C18 21 21 18 23 9Z" fill="var(--gold)" />
    </g></g>
    <g transform="translate(40 228)"><g className="transition-build-piece transition-build-piece--three">
      <SceneTile width={48} height={45} fill="var(--card-mint)" />
      <rect x="10" y="12" width="28" height="5" rx="2.5" fill="var(--green)" />
      <rect x="10" y="23" width="20" height="5" rx="2.5" fill="var(--green)" />
    </g></g>
    <g transform="translate(236 226)"><g className="transition-build-piece transition-build-piece--four">
      <SceneTile width={46} height={46} fill="var(--card-peach)" />
      <circle cx="23" cy="23" r="11" fill="var(--coral)" />
      <circle cx="23" cy="23" r="4" fill="var(--card-peach)" />
    </g></g>
    <g className="transition-build-shine"><path d="M160 16C161 25 163 27 172 28C163 29 161 31 160 40C159 31 157 29 148 28C157 27 159 25 160 16Z" fill="var(--rose)" /></g>
    <circle className="transition-build-dot" cx="159" cy="287" r="5" fill="var(--lavender)" />
  </>;
}

function SyncingScene() {
  return <>
    <circle cx="160" cy="160" r="128" fill="var(--mint-soft)" />
    <path d="M43 215C97 290 222 290 277 215" stroke="var(--mint)" strokeWidth="7" strokeLinecap="round" fill="none" />
    <g transform="translate(25 175)"><g className="transition-sync-left">
      <rect width="44" height="53" rx="19" fill="var(--lavender)" />
      <circle cx="17" cy="24" r="2.3" fill="var(--ink)" /><circle cx="28" cy="24" r="2.3" fill="var(--ink)" />
    </g></g>
    <g transform="translate(251 175)"><g className="transition-sync-right">
      <rect width="44" height="53" rx="19" fill="var(--rose)" />
      <circle cx="16" cy="24" r="2.3" fill="var(--ink)" /><circle cx="27" cy="24" r="2.3" fill="var(--ink)" />
    </g></g>
    <g transform="translate(43 210)"><g className="transition-sync-heart"><g transform="scale(.48)"><path d={HEART} fill="var(--primary)" /></g></g></g>
    <circle className="transition-sync-dot" cx="103" cy="51" r="6" fill="var(--lavender)" />
    <circle className="transition-sync-dot transition-sync-dot--other" cx="217" cy="51" r="6" fill="var(--rose)" />
  </>;
}

function ActiveTransitionSplash({ variant, partner = "adil", displayName, subtitle }: TransitionSplashProps) {
  const [paused, setPaused] = useState(() => typeof document !== "undefined" && document.visibilityState === "hidden");
  useEffect(() => {
    const update = () => setPaused(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const title = variant === "welcome" ? (displayName ? `Hoş geldin ${displayName}!` : "Hoş geldin!")
    : variant === "updating" ? "Dünyamıza yeni güzellikler" : "İkimizin dünyası buluşuyor";
  const description = subtitle ?? (variant === "welcome" ? "Sen gelince burası daha güzel."
    : variant === "updating" ? "ADSE'nin yeni sürümü açılıyor." : "Birlikte biriktirdiklerimiz hazırlanıyor.");
  return (
    <div className={"transition-splash transition-splash--" + variant} data-paused={paused} data-partner={partner} role="status" aria-live="polite" aria-atomic="true">
      <div className="transition-scene" aria-hidden="true">
        <svg viewBox="0 0 320 320" fill="none" className="transition-scene-art">
          {variant === "welcome" ? <WelcomeScene /> : variant === "updating" ? <UpdatingScene /> : <SyncingScene />}
        </svg>
        <BrandLogo size={156} mode={variant} className="transition-logo" />
      </div>
      <div className="transition-copy">
        <span className="transition-eyebrow">ADSE · İKİMİZİN DÜNYASI</span>
        <h2 style={{ overflowWrap: "anywhere" }}>{title}</h2>
        <p>{description}</p>
      </div>
      {variant !== "welcome" && <div className="transition-waiting" aria-hidden="true"><i /><i /><i /></div>}
    </div>
  );
}

export function TransitionSplash(props: TransitionSplashProps) {
  return props.visible ? <ActiveTransitionSplash key={props.variant} {...props} /> : null;
}
