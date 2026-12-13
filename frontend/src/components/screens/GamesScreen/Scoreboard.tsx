import { useState } from "react";
import type { PartnerId } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId } from "@/hooks/useNotificationTarget";
import { getGameScores } from "@/utils/gameScores";
import { getPartners } from "@/utils/partners";

const scoreFormat = new Intl.NumberFormat("tr-TR");
const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const partners = ["adil", "sevgi"] as const;

function ScorePair({ scores }: { scores: Record<PartnerId, number> }) {
  const { state } = useAppStore();
  const profiles = getPartners(state);
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {partners.map((seat) => (
        <div key={seat} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span style={{ flex: 1, minWidth: 0 }}>{profiles[seat].name}</span>
          <strong style={{ maxWidth: "55%" }}>{scoreFormat.format(scores[seat])} puan</strong>
        </div>
      ))}
    </div>
  );
}

interface ScoreboardProps {
  hasActiveRace: boolean;
  hasManualPoints: boolean;
}

export function Scoreboard({ hasActiveRace, hasManualPoints }: ScoreboardProps) {
  const { state, resetGameScores } = useAppStore();
  const [sheet, setSheet] = useState<"reset" | "history" | null>(null);
  const scores = getGameScores(state);
  const profiles = getPartners(state);
  const history = state.scoreSeasons ?? [];
  const diff = scores.adil - scores.sevgi;
  const leader = diff === 0 ? null : profiles[diff > 0 ? "adil" : "sevgi"];
  const canReset = hasActiveRace || hasManualPoints || scores.adil > 0 || scores.sevgi > 0;
  const scoreSize = Math.max(13, Math.min(34, Math.floor(115 / scoreFormat.format(Math.max(scores.adil, scores.sevgi)).length)));

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: "clamp(21px, 6.6vw, 25px)", lineHeight: 1.3, letterSpacing: "-.85px", margin: 0 }}>Tatlı bir rekabet</h1>
        {history.length > 0 && (
          <Squircle as="button" radius={radii.button} background={colors.surface} onClick={() => setSheet("history")}
            style={{ display: "flex", gap: 5, alignItems: "center", minHeight: 44, padding: "8px 11px", color: colors.textSecondary, fontSize: 12, fontWeight: 700 }}>
            <Icon name="clock" size={18} /> Önceki turlar
          </Squircle>
        )}
      </div>

      <Squircle radius={radii.card} background={colors.cardLavender} role="group" aria-label="Puanlarımız"
        style={{ padding: "14px 14px 8px", display: "grid", gap: 7, gridTemplateColumns: "minmax(0,1fr)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 19% minmax(0,1fr)", alignItems: "stretch" }}>
          {partners.map((seat) => {
            const name = profiles[seat].name;
            return (
              <Squircle key={seat} radius={radii.md} background={colors.surfaceRaised}
                id={!state.reflexRecords[seat] ? notificationTargetId("games", seat) : undefined}
                style={{ gridColumn: seat === "adil" ? 1 : 3, gridRow: 1, display: "grid", alignContent: "center", textAlign: "center", gap: 3, padding: "11px 6px" }}>
                <strong title={name} style={{
                  fontSize: 13, color: seat === "adil" ? colors.blue : colors.primary,
                  minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                }}>{name}</strong>
                <strong style={{ fontSize: scoreSize, lineHeight: 1.15, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
                  {scoreFormat.format(scores[seat])}
                </strong>
                <span style={{ fontSize: 11, color: colors.textSecondary }}>puan</span>
              </Squircle>
            );
          })}
          <div style={{ position: "relative", gridColumn: 2, gridRow: 1, display: "grid", placeItems: "center" }}>
            <Icon name="trophy" size={46} trigger={diff} animate="once" />
            <Icon name="heart" size={13} style={{ position: "absolute", top: "10%", left: "8%", transform: "rotate(-16deg)" }} />
            <Icon name="spark" size={14} style={{ position: "absolute", bottom: "12%", right: "8%" }} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
          <div role="status" style={{ display: "flex", gap: 5, alignItems: "center", minWidth: 0, fontSize: 13, fontWeight: 800 }}>
            <Icon name={leader ? "crown" : "heart"} size={20} />
            {leader ? (
              <span style={{ minWidth: 0 }}>
                <bdi style={{ display: "inline-block", maxWidth: "100%", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", verticalAlign: "bottom" }}>
                  {leader.name}
                </bdi>{" "}{scoreFormat.format(Math.abs(diff))} puan önde
              </span>
            ) : scores.adil ? "Puanlar eşit" : "İlk puan kimden?"}
          </div>
          <Squircle as="button" radius={radii.button} aria-label="Puanları sıfırla" disabled={!canReset}
            style={{ display: "flex", alignItems: "center", flexShrink: 0, gap: 5, paddingInline: 8, minHeight: 44, fontSize: 12, fontWeight: 800, color: colors.ink, opacity: canReset ? 1 : 0.5 }}
            onClick={() => setSheet("reset")}>
            <Icon name="sync" size={17} /> Sıfırla
          </Squircle>
        </div>
      </Squircle>

      <BottomSheet open={sheet === "history"} title="Önceki turlar" onClose={() => setSheet(null)}>
        {history.map((season) => (
          <Squircle key={season.id} radius={radii.md} background={colors.lavenderSoft} style={{ padding: 14, display: "grid", gap: 8 }}>
            <span style={{ fontSize: 12, color: colors.textSecondary, fontWeight: 700 }}>{dateFormat.format(season.updatedAt)}</span>
            <ScorePair scores={season.scores} />
          </Squircle>
        ))}
      </BottomSheet>
      <BottomSheet open={sheet === "reset"} title="Puanları sıfırla" onClose={() => setSheet(null)}>
        <Squircle radius={radii.md} background={colors.lavenderSoft} style={{ padding: 14, display: "grid", gap: 10 }}>
          <strong style={{ fontSize: 14 }}>Bu turun puanları</strong>
          <ScorePair scores={scores} />
        </Squircle>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
          İkinizin de yarışma ve bonus puanları sıfırlanacak. Son 10 turun skorlarını “Önceki turlar”da görebilirsiniz.
          Refleks rekorları ve soru geçmişi korunacak.
        </p>
        {hasActiveRace && (
          <Squircle radius={radii.md} background={colors.goldSoft} style={{ padding: 12, fontSize: 13, lineHeight: 1.6 }}>
            Devam eden adım yarışı da son paylaştığınız adımlarla bitecek.
          </Squircle>
        )}
        <Button fullWidth disabled={!canReset} onClick={() => { resetGameScores(); setSheet(null); }}>Sıfırla ve yeni tura başla</Button>
        <Button fullWidth variant="secondary" onClick={() => setSheet(null)}>Vazgeç</Button>
      </BottomSheet>
    </>
  );
}
