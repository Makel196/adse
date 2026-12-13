import { getPartners } from "@/utils/partners";
import { useState } from "react";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { QUIZ_TEMPLATES } from "@/constants/quizQuestions";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId } from "@/hooks/useNotificationTarget";

/**
 * Birbirini Ne Kadar Tanıyorsun? — Asenkron online çift quiz oyunu.
 * Path: src/components/organisms/CoupleQuizGame/CoupleQuizGame.tsx
 */
export function CoupleQuizGame() {
  const { state, activePartner, createQuizRound, answerQuizRound, notificationDestination } = useAppStore();
  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const partnerName = partners[me === "adil" ? "sevgi" : "adil"].name;

  const [templateIndex, setTemplateIndex] = useState(0);
  const template = QUIZ_TEMPLATES[templateIndex % QUIZ_TEMPLATES.length];

  const targetRound = notificationDestination?.category === "games"
    ? state.quizRounds.find((round) => round.id === notificationDestination.entityId) : undefined;
  const pendingForMe = state.quizRounds.filter(
    (q) => q.author !== me && !q.guessedAnswer,
  );
  if (targetRound && pendingForMe.includes(targetRound)) pendingForMe.sort((a, b) => Number(b.id === targetRound.id) - Number(a.id === targetRound.id));
  const recentAnswered = state.quizRounds.filter((q) => Boolean(q.guessedAnswer)).slice(0, 4);
  if (targetRound?.guessedAnswer && !recentAnswered.includes(targetRound)) recentAnswered.unshift(targetRound);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {targetRound && targetRound.author === me && !targetRound.guessedAnswer && <Surface id={notificationTargetId("games", targetRound.id)} padding={18}>
        <strong style={{ fontSize: 15, color: colors.ink }}>{targetRound.question}</strong>
        <p style={{ fontSize: 12, color: colors.textSecondary, margin: "8px 0 0" }}>{partnerName} henüz cevaplamadı.</p>
      </Surface>}
      {pendingForMe.length > 0 && (
        <Surface id={notificationTargetId("games", pendingForMe[0].id)} background={colors.mintSoft} radius={radii.card} padding={18}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ minWidth: 0 }}>
                <Badge label={`${partnerName} sana sordu! (+5 Puan)`} background={colors.surfaceRaised} color={colors.green} />
              </div>
              <Icon name="spark" size={20} />
            </div>
            <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
              {pendingForMe[0].question}
            </span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {pendingForMe[0].options.map((opt) => (
                <Squircle
                  key={opt}
                  as="button"
                  onClick={() => answerQuizRound(pendingForMe[0].id, opt)}
                  radius={radii.md}
                  background={colors.surface}
                  borderColor={colors.border}
                  borderWidth={1}
                  style={{
                    minHeight: 44,
                    padding: "12px 10px",
                    fontSize: 12,
                    fontWeight: 700,
                    color: colors.ink,
                    textAlign: "center",
                  }}
                >
                  {opt}
                </Squircle>
              ))}
            </div>
          </div>
        </Surface>
      )}

      <Surface radius={radii.card} padding={18}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
                Bir soru gönder
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon="shuffle"
              style={{ flexShrink: 0 }}
              onClick={() => setTemplateIndex((i) => (i + 1) % QUIZ_TEMPLATES.length)}
            >
              Değiştir
            </Button>
          </div>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.textSecondary }}>
            Kendi cevabını seç, {partnerName} tahmin etsin!
          </p>

          <Squircle radius={radii.md} background={colors.surfaceAlt} style={{ padding: 14 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}>
              {template.question}
            </span>
          </Squircle>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {template.options.map((option) => (
              <Squircle
                key={option}
                as="button"
                onClick={() => {
                  createQuizRound({
                    question: template.question,
                    options: template.options,
                    secretAnswer: option,
                  });
                  setTemplateIndex((i) => (i + 1) % QUIZ_TEMPLATES.length);
                }}
                radius={radii.md}
                background={colors.primarySoft}
                style={{
                  minHeight: 44,
                  padding: "12px 10px",
                  fontSize: 12,
                  fontWeight: 700,
                  color: colors.primary,
                  textAlign: "center",
                }}
              >
                {option}
              </Squircle>
            ))}
          </div>
        </div>
      </Surface>

      {recentAnswered.length > 0 && (
        <Surface radius={radii.card} padding={16}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}>
              Son Quiz Sonuçları
            </span>
            {recentAnswered.map((round) => (
              <Squircle
                key={round.id}
                id={notificationTargetId("games", round.id)}
                radius={radii.md}
                background={round.isCorrect ? colors.mintSoft : colors.coralSoft}
                style={{ padding: 12 }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>
                    {round.question}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: colors.textSecondary }}>
                    Tahmin: {round.guessedAnswer} · Doğru Cevap: {round.secretAnswer}{" "}
                    {round.isCorrect ? "(Bildin! +5p)" : "(Kaçtı!)"}
                  </span>
                </div>
              </Squircle>
            ))}
          </div>
        </Surface>
      )}
    </div>
  );
}
