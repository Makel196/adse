import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { IntroBackdrop } from "./IntroBackdrop";
import type { SplashScreenProps } from "./SplashScreen.types";

export const ADSE_INTRO_DURATION_MS = 1850;
export const ADSE_INTRO_EXIT_MS = 260;

function prefersSimpleEntrance() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const [simple] = useState(prefersSimpleEntrance);
  const onDoneRef = useRef(onDone);
  const active = useRef(false);
  const completed = useRef(false);
  const isExiting = useRef(false);
  const timers = useRef<number[]>([]);
  const skipButton = useRef<HTMLButtonElement>(null);
  onDoneRef.current = onDone;
  const exitDuration = simple ? 140 : ADSE_INTRO_EXIT_MS;

  const cancelTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  const finish = useCallback(() => {
    if (!active.current || completed.current) return;
    completed.current = true;
    cancelTimers();
    onDoneRef.current();
  }, [cancelTimers]);

  const skip = useCallback(() => {
    if (!active.current || completed.current || isExiting.current) return;
    isExiting.current = true;
    cancelTimers();
    setExiting(true);
    timers.current.push(window.setTimeout(finish, exitDuration));
  }, [cancelTimers, exitDuration, finish]);

  useEffect(() => {
    active.current = true;
    completed.current = false;
    isExiting.current = false;
    const duration = simple ? 420 : ADSE_INTRO_DURATION_MS;
    timers.current.push(window.setTimeout(() => {
      isExiting.current = true;
      setExiting(true);
    }, duration - exitDuration));
    timers.current.push(window.setTimeout(finish, duration));
    skipButton.current?.focus({ preventScroll: true });
    return () => {
      active.current = false;
      cancelTimers();
    };
  }, [cancelTimers, exitDuration, finish, simple]);

  return (
    <div
      className={`adse-entrance${exiting ? " adse-entrance--exiting" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="ADSE açılışı"
      aria-describedby="adse-entrance-description"
      style={{ "--entrance-exit-duration": `${exitDuration}ms` } as CSSProperties}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          skip();
        }
      }}
    >
      <button ref={skipButton} type="button" className="entrance-skip" onClick={skip} disabled={exiting}>
        Geç <span aria-hidden="true">›</span>
      </button>
      <div className="entrance-scene">
        <IntroBackdrop />
        <BrandLogo size={224} mode="intro" className="entrance-couple" />
      </div>
      <div className="entrance-copy">
        <h1 className="entrance-wordmark" aria-label="ADSE">
          <span aria-hidden="true">a</span>
          <span aria-hidden="true">d</span>
          <span aria-hidden="true">s</span>
          <span aria-hidden="true">e</span>
          <span className="entrance-wordmark-dot" aria-hidden="true">.</span>
        </h1>
        <p className="entrance-names">Adil <span aria-hidden="true">&amp;</span> Sevgi</p>
        <p id="adse-entrance-description" className="entrance-tagline">İkimizin küçük dünyası.</p>
      </div>
      <span className="entrance-bottom-heart" aria-hidden="true">♥</span>
    </div>
  );
}
