import { getPartners } from "@/utils/partners";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { playSound } from "@/services/soundService";

type Phase = "idle" | "waiting" | "ready" | "result" | "early";

/**
 * İki kişilik refleks hız düellosu mini oyunu.
 * Path: src/components/organisms/ReflexDuelGame/ReflexDuelGame.tsx
 */
export function ReflexDuelGame() {
  const { state, activePartner, recordReflexScore } = useAppStore();
  const partners = getPartners(state);
  const [phase, setPhase] = useState<Phase>("idle");
  const [lastMs, setLastMs] = useState<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function startRound() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setPhase("waiting");
    const delay = 1400 + Math.floor(Math.random() * 2400);
    timerRef.current = window.setTimeout(() => {
      startTimeRef.current = performance.now();
      setPhase("ready");
      playSound("ready");
    }, delay);
  }

  function handleTap() {
    if (phase === "waiting") {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setPhase("early");
      playSound("error");
      return;
    }
    if (phase === "ready") {
      const elapsed = Math.max(
        80,
        Math.round(performance.now() - startTimeRef.current),
      );
      setLastMs(elapsed);
      setPhase("result");
      const isRecord = recordReflexScore(elapsed);
      playSound(isRecord ? "celebrate" : "success");
    }
  }

  const adilBest = state.reflexRecords.adil?.bestMs;
  const sevgiBest = state.reflexRecords.sevgi?.bestMs;
  const currentName = partners[activePartner ?? "adil"].name;

  const boxBg =
    phase === "ready"
      ? colors.mint
      : phase === "waiting"
        ? colors.coralSoft
        : phase === "early"
          ? colors.dangerSoft
          : colors.surfaceAlt;

  return (
    <Surface radius={radii.card} padding={18}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
              Refleks Düellosu
            </span>
            <span style={{ fontSize: 12, color: colors.textSecondary }}>
              Yeşil yandığı anda dokun! Rekor kıran +3 puan alır.
            </span>
          </div>
          <Icon name="bolt" size={24} />
        </div>

        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}
        >
          <Squircle
            radius={radii.md}
            background={colors.primarySoft}
            style={{ padding: 12 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <Badge partner="adil" />
              <span
                style={{ fontSize: 18, fontWeight: 800, color: colors.ink }}
              >
                {adilBest ? `${adilBest} ms` : "Henüz yok"}
              </span>
            </div>
          </Squircle>

          <Squircle
            radius={radii.md}
            background={colors.roseSoft}
            style={{ padding: 12 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <Badge partner="sevgi" />
              <span
                style={{ fontSize: 18, fontWeight: 800, color: colors.ink }}
              >
                {sevgiBest ? `${sevgiBest} ms` : "Henüz yok"}
              </span>
            </div>
          </Squircle>
        </div>

        <Squircle
          as="button"
          onClick={
            phase === "waiting" || phase === "ready" ? handleTap : startRound
          }
          radius={radii.lg}
          background={boxBg}
          borderColor={colors.border}
          borderWidth={1}
          style={{
            width: "100%",
            minHeight: 144,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: 16,
            textAlign: "center",
          }}
        >
          {phase === "idle" && (
            <>
              <Icon name="target" size={32} />
              <span
                style={{ fontSize: 15, fontWeight: 800, color: colors.ink }}
              >
                {currentName} için Başlat
              </span>
              <span style={{ fontSize: 12, color: colors.textSecondary }}>
                Dokun ve rengin yeşile dönmesini bekle
              </span>
            </>
          )}
          {phase === "waiting" && (
            <>
              <Icon name="clock" size={32} />
              <span
                style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}
              >
                Hazır ol... Bekle!
              </span>
            </>
          )}
          {phase === "ready" && (
            <>
              <Icon name="bolt" size={36} />
              <span
                style={{ fontSize: 20, fontWeight: 800, color: colors.ink }}
              >
                ŞİMDİ DOKUN!
              </span>
            </>
          )}
          {phase === "early" && (
            <>
              <Icon name="close" size={30} color={colors.danger} />
              <span
                style={{ fontSize: 15, fontWeight: 800, color: colors.danger }}
              >
                Çok erken dokundun! Tekrar denemek için dokun.
              </span>
            </>
          )}
          {phase === "result" && (
            <>
              <Icon name="trophy" size={32} />
              <span
                style={{ fontSize: 22, fontWeight: 800, color: colors.ink }}
              >
                {lastMs} ms
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: colors.textSecondary,
                }}
              >
                Yeni tur için tekrar dokun
              </span>
            </>
          )}
        </Squircle>

        {(phase === "result" || phase === "early") && (
          <Button
            variant="secondary"
            fullWidth
            icon="sync"
            onClick={startRound}
          >
            Tekrar Oyna
          </Button>
        )}
      </div>
    </Surface>
  );
}
