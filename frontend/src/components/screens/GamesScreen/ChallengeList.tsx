import { useState } from "react";
import type { ChallengeItem } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { Icon, ICON_NAMES } from "@/components/atoms/Icon";
import { ProgressBar } from "@/components/atoms/ProgressBar";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId } from "@/hooks/useNotificationTarget";
import { getPartners } from "@/utils/partners";
import { ChallengeEditor } from "./ChallengeEditor";

const points = new Intl.NumberFormat("tr-TR");
const hasPoints = ({ scores }: ChallengeItem) => scores.adil > 0 || scores.sevgi > 0;
type Action = "manage" | "reset" | "delete";
const titles = { manage: "Yarışma seçenekleri", reset: "Rövanş zamanı mı?", delete: "Yarışma silinsin mi?" };

interface ChallengeCardProps {
  challenge: ChallengeItem;
  onAction: (action: Action) => void;
}

function ChallengeCard({ challenge, onAction }: ChallengeCardProps) {
  const { state, incrementChallengeScore } = useAppStore();
  const profiles = getPartners(state);
  const { scores, targetScore, title, description, id } = challenge;
  const finished = Math.max(scores.adil, scores.sevgi) >= targetScore;
  const winner = scores.adil === scores.sevgi ? null : profiles[scores.adil > scores.sevgi ? "adil" : "sevgi"];
  const icon = ICON_NAMES.find((name) => name === challenge.icon) ?? "trophy";

  return (
    <Surface id={notificationTargetId("games", id)} padding={14}
      style={{ display: "grid", gap: 11, gridTemplateColumns: "minmax(0,1fr)" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <Squircle radius={radii.button} background={colors.goldSoft}
          style={{ display: "grid", placeItems: "center", width: 42, height: 42, flexShrink: 0 }}>
          <Icon name={finished ? "crown" : icon} size={24} />
        </Squircle>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ fontSize: 16, lineHeight: 1.4, margin: "0 0 3px" }}>{title}</h3>
          <span style={{ display: "block", fontSize: 12, color: colors.textSecondary }}>
            Hedef · {points.format(targetScore)} puan
          </span>
        </div>
        <Squircle as="button" background={colors.surfaceAlt} radius={radii.button} className="icon-button"
          aria-label={`Yarışma seçenekleri · ${title}`} onClick={() => onAction("manage")}>
          <Icon name="settings" size={21} />
        </Squircle>
      </div>
      {description && <p style={{ fontSize: 13, lineHeight: 1.55, margin: 0, color: colors.textSecondary }}>{description}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
        {(["adil", "sevgi"] as const).map((seat) => {
          const score = scores[seat];
          const name = profiles[seat].name;
          const color = seat === "adil" ? colors.blue : colors.primary;
          return (
            <Squircle key={seat} radius={radii.md} background={seat === "adil" ? colors.lavenderSoft : colors.roseSoft}
              style={{ padding: 8, display: "grid", gap: 8, gridTemplateColumns: "minmax(0,1fr)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                <strong style={{ color, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={name}>{name}</strong>
                <strong style={{ fontSize: 17, fontVariantNumeric: "tabular-nums", color: colors.ink }}>{points.format(score)}</strong>
              </div>
              <ProgressBar value={score} max={targetScore} color={color} trackColor={colors.surfaceRaised} height={6} />
              <div style={{ display: "grid", gridTemplateColumns: "minmax(44px,2fr) minmax(44px,3fr)", gap: 5, alignSelf: "end" }}>
                {([-1, 1] as const).map((delta) => {
                  const disabled = delta > 0 ? finished : score <= 0;
                  return (
                    <Squircle key={delta} as="button" radius={radii.xs} background={delta > 0 ? color : colors.surfaceRaised}
                      aria-label={`${name} puanını bir ${delta > 0 ? "artır" : "azalt"}`} disabled={disabled}
                      onClick={() => incrementChallengeScore(id, seat, delta)}
                      style={{ padding: 0, minHeight: 44, color: delta > 0 ? colors.onPrimary : colors.ink,
                        opacity: disabled ? 0.42 : 1, fontSize: 15, fontWeight: 800 }}>
                      {delta > 0 ? "+1" : "−1"}
                    </Squircle>
                  );
                })}
              </div>
            </Squircle>
          );
        })}
      </div>
      {finished && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <strong role="status" style={{ fontSize: 13, lineHeight: 1.5, color: colors.green, flex: "1 1 115px" }}>
            {winner ? `${winner.name} kazandı!` : "İkiniz de hedefe ulaştınız!"}
          </strong>
          <Button size="sm" variant="secondary" onClick={() => onAction("reset")}>Rövanş</Button>
        </div>
      )}
    </Surface>
  );
}

export function ChallengeList({ challenges }: { challenges: ChallengeItem[] }) {
  const { resetChallengeScore, deleteChallenge } = useAppStore();
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState<{ id: string; action: Action } | null>(null);
  const chosen = challenges.find((item) => item.id === selection?.id);
  const action = selection?.action ?? "manage";
  const close = () => setSelection(null);
  const start = () => setEditing(true);

  return (
    <section style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0,1fr)" }}>
      {challenges.length > 0 ? (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h2 style={{ fontSize: 17, margin: 0, letterSpacing: "-.4px" }}>Yarışmalarımız</h2>
            <Button size="sm" icon="plus" onClick={start}>Yeni yarışma</Button>
          </div>
          {challenges.map((challenge) => (
            <ChallengeCard key={challenge.id} challenge={challenge}
              onAction={(next) => setSelection({ id: challenge.id, action: next })} />
          ))}
        </>
      ) : (
        <Surface padding={16} style={{ display: "grid", gap: 12 }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>İlk yarışımız ne olsun?</h2>
          <p style={{ fontSize: 13, lineHeight: 1.55, color: colors.textSecondary, margin: 0 }}>
            Şiir düellosu, renk avı ya da sizin kurallarınızla yepyeni bir yarışma.
          </p>
          <Button fullWidth icon="plus" onClick={start}>Yeni yarışma</Button>
        </Surface>
      )}
      {editing && <ChallengeEditor onClose={() => setEditing(false)} />}
      {chosen && <BottomSheet open title={titles[action]} onClose={close}>
        <strong style={{ fontSize: 16 }}>{chosen.title}</strong>
        {action === "manage" ? (
          <>
            <Button fullWidth variant="secondary" icon="sync" disabled={!hasPoints(chosen)}
              onClick={() => setSelection({ id: chosen.id, action: "reset" })}>Bu yarışı sıfırla</Button>
            <Button fullWidth variant="danger" icon="trash" onClick={() => setSelection({ id: chosen.id, action: "delete" })}>Yarışmayı sil</Button>
          </>
        ) : (
          <>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              {action === "delete"
                ? "Bu yarışma ikinizin listesinden silinecek. Burada aldığınız puanlar toplamdan düşecek."
                : "Yalnız bu yarışmadaki puanlarınız sıfırlanacak ve toplamdan düşecek. Diğer yarışmalar değişmeyecek."}
            </p>
            <Button fullWidth variant={action === "delete" ? "danger" : "primary"}
              disabled={action === "reset" && !hasPoints(chosen)}
              onClick={() => {
                if (action === "delete") deleteChallenge(chosen.id);
                else resetChallengeScore(chosen.id);
                close();
              }}>
              {action === "delete" ? "Evet, yarışmayı sil" : "Sıfırdan başla"}
            </Button>
          </>
        )}
        <Button variant="link" fullWidth onClick={close}>Vazgeç</Button>
      </BottomSheet>}
    </section>
  );
}
