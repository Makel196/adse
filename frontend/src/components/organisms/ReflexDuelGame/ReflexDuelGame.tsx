import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { playSound } from "@/services/soundService";
import { REFLEX_WINDOW_MS, reflexResult } from "@/utils/miniGameRules";
import { getPartners } from "@/utils/partners";

type Phase = "idle" | "waiting" | "ready" | "result" | "early" | "expired" | "cancelled";

export function ReflexDuelGame() {
  const { state, recordReflexScore } = useAppStore();
  const partners = getPartners(state);
  const [phase, setPhase] = useState<Phase>("idle");
  const [times, setTimes] = useState<number[]>([]);
  const [record, setRecord] = useState(false);
  const startedAt = useRef<number | null>(null);
  const contact = useRef<{ id: number; at: number; x: number; y: number } | null>(null);
  const active = useRef(false);
  const first = state.reflexRecords.adil?.bestMs;
  const second = state.reflexRecords.sevgi?.bestMs;
  const comparison = first && second
    ? first === second ? "Rekorlarınız eşit!" : `${partners[first < second ? "adil" : "sevgi"].name} ${Math.abs(first - second)} ms önde`
    : "En kısa süre kazanır.";
  const playing = phase === "waiting" || phase === "ready";

  function stop(reason: Phase) {
    if (!active.current) return;
    active.current = false;
    startedAt.current = null;
    contact.current = null;
    setPhase(reason);
  }

  useEffect(() => {
    const cancel = () => stop("cancelled");
    const visibility = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", cancel);
    window.addEventListener("pagehide", cancel);
    window.addEventListener("adse-app-hidden", cancel);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("adse-app-hidden", cancel);
    };
  }, []);

  // Start the stopwatch when the signal is committed, never while React is preparing the frame.
  useLayoutEffect(() => {
    if (phase === "waiting") {
      const timer = window.setTimeout(() => {
        if (!active.current) return;
        if (document.hidden) stop("cancelled");
        else setPhase("ready");
      }, 1400 + Math.floor(Math.random() * 2400));
      return () => window.clearTimeout(timer);
    }
    if (phase === "ready") {
      startedAt.current = performance.now();
      playSound("ready");
      const timer = window.setTimeout(() => stop("expired"), REFLEX_WINDOW_MS);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  function start() {
    if (active.current || document.hidden) return;
    active.current = true;
    startedAt.current = null;
    setPhase("waiting");
  }

  function react(at = performance.now()) {
    if (!active.current) return;
    if (document.hidden) return stop("cancelled");
    const result = startedAt.current === null ? "early" : reflexResult(at - startedAt.current);
    if (typeof result !== "number") {
      stop(result);
      playSound("error");
      return;
    }
    stop("result");
    setTimes(values => [result, ...values].slice(0, 5));
    const improved = recordReflexScore(result);
    setRecord(improved);
    if (!improved) playSound("success");
  }

  const prompt = {
    idle: "Düelloyu başlat",
    waiting: "Yeşili bekle…",
    ready: "Şimdi dokun!",
    result: `${times[0]} ms`,
    early: "Biraz erken!",
    expired: "Süre doldu",
    cancelled: "Tur durduruldu",
  }[phase];
  const hint = {
    idle: "Yeşil yanınca buraya dokun.",
    waiting: "Hazır ol, henüz dokunma.",
    ready: "",
    result: record ? "Yeni kişisel rekor · +3 puan" : "Biraz daha hızlanabilir misin?",
    early: "Yeşil ışığı gördüğünde dokun.",
    expired: "10 saniye geçti. Bu tur sayılmadı.",
    cancelled: "Ekrandan ayrılınca bu turu saymadık.",
  }[phase];

  return (
    <Surface padding={16}>
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Refleks düellosu</h2>
          <p style={{ margin: "5px 0 0", fontSize: 13, lineHeight: 1.55, color: colors.textSecondary }}>
            Kendi rekorunu her kırdığında 3 puan kazanırsın.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
          {(["adil", "sevgi"] as const).map(seat => {
            const best = state.reflexRecords[seat]?.bestMs;
            return <Squircle key={seat} radius={radii.md} background={seat === "adil" ? colors.lavenderSoft : colors.roseSoft}
              style={{ padding: 12, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
              <Badge partner={seat} />
              <strong style={{ fontSize: 16, marginTop: "auto" }}>{best ? `${best} ms` : "Henüz yok"}</strong>
            </Squircle>;
          })}
        </div>
        <span style={{ fontSize: 13, color: colors.textSecondary, textAlign: "center" }}>{comparison}</span>

        <Squircle
          as={playing || phase === "idle" ? "button" : "div"}
          onPointerDown={event => {
            if (!playing || !event.isPrimary || event.button !== 0) return;
            contact.current = { id: event.pointerId, at: performance.now(), x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={event => {
            const press = contact.current;
            if (!press || press.id !== event.pointerId) return;
            if (Math.hypot(press.x - event.clientX, press.y - event.clientY) > 12) stop("cancelled");
            else react(press.at);
          }}
          onPointerCancel={() => stop("cancelled")}
          onKeyDown={event => {
            if (event.key !== "Enter" && event.key !== " ") return;
            if (event.repeat || playing) event.preventDefault();
            if (!event.repeat && playing) react();
          }}
          onClick={phase === "idle" ? start : playing ? event => { if (event.detail === 0) react(); } : undefined}
          radius={radii.card}
          aria-live="polite"
          aria-atomic="true"
          background={phase === "ready" ? colors.mint : phase === "waiting" ? colors.coralSoft :
            phase === "result" ? colors.goldSoft : phase === "early" ? colors.dangerSoft : colors.surfaceAlt}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            gap: 8, padding: 14, width: "100%", minHeight: 156, textAlign: "center", userSelect: "none" }}
        >
          <Icon name={phase === "result" ? "trophy" : phase === "waiting" ? "clock" : phase === "ready" ? "bolt" : "target"}
            size={36} trigger={phase} />
          <strong style={{ fontSize: 20, color: colors.ink }}>{prompt}</strong>
          {hint && <span style={{ fontSize: 13, lineHeight: 1.5, color: colors.textSecondary }}>{hint}</span>}
        </Squircle>

        {!playing && phase !== "idle" && <Button fullWidth icon="sync" onClick={start}>Tekrar oyna</Button>}
        {times.length > 1 && <div style={{ display: "grid", gap: 8 }}>
          <span style={{ fontSize: 12, color: colors.textSecondary }}>
            Son {times.length} turda ortalaman {Math.round(times.reduce((sum, time) => sum + time, 0) / times.length)} ms
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {times.map((time, index) => <Badge key={index} label={`${time} ms`}
              background={time === Math.min(...times) ? colors.mintSoft : colors.surfaceAlt}
              color={time === Math.min(...times) ? colors.green : colors.textSecondary} />)}
          </div>
        </div>}
      </div>
    </Surface>
  );
}
