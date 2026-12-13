import { useMemo, useState } from "react";
import type { QuizRound } from "@shared/types";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { QUIZ_TEMPLATES } from "@/constants/quizQuestions";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId } from "@/hooks/useNotificationTarget";
import { availableQuestions } from "@/utils/miniGameRules";
import { getPartners } from "@/utils/partners";
import { CustomQuestion, QuizChoices } from "./QuizChoices";

const stack = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 };
const caption = { margin: 0, fontSize: 13, lineHeight: 1.55, color: colors.textSecondary };

function QuizResult({ round }: { round: QuizRound }) {
  const { state, activePartner } = useAppStore();
  const me = activePartner ?? "adil";
  const guesser = round.guessedBy ?? (round.author === "adil" ? "sevgi" : "adil");
  const otherName = getPartners(state)[guesser].name;
  const summary = round.isCorrect
    ? guesser === me ? "Bildin! +5 puan" : `${otherName} bildi! +5 puan`
    : guesser === me ? "Bu kez olmadı" : `${otherName} bu kez bilemedi`;
  return (
    <Squircle id={notificationTargetId("games", round.id)} radius={radii.md}
      background={round.isCorrect ? colors.mintSoft : colors.coralSoft} style={{ ...stack, gap: 5, padding: 14 }}>
      <strong style={{ fontSize: 13, color: round.isCorrect ? colors.green : colors.ink }}>{summary}</strong>
      <span style={{ fontSize: 14, fontWeight: 700 }}>{round.question}</span>
      <span style={caption}>{guesser === me ? "Tahminin" : "Tahmini"} · {round.guessedAnswer}</span>
      {!round.isCorrect && <span style={caption}>Doğru cevap · {round.secretAnswer}</span>}
    </Squircle>
  );
}

export function CoupleQuizGame() {
  const { state, activePartner, createQuizRound, answerQuizRound, notificationDestination } = useAppStore();
  const me = activePartner ?? "adil";
  const partnerName = getPartners(state)[me === "adil" ? "sevgi" : "adil"].name;
  const [customOpen, setCustomOpen] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [justAnswered, setJustAnswered] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const targetId = notificationDestination?.category === "games" ? notificationDestination.entityId : null;
  const rounds = useMemo(() => [...state.quizRounds].sort((a, b) =>
    Number(b.id === targetId) - Number(a.id === targetId) || b.updatedAt - a.updatedAt), [state.quizRounds, targetId]);
  const incoming = rounds.filter(round => round.author !== me && !round.guessedAnswer);
  const pending = rounds.filter(round => round.author === me && !round.guessedAnswer);
  const history = rounds.filter(round => !!round.guessedAnswer);
  const latest = history.find(round => round.id === justAnswered);
  const recent = history.filter(round => round !== latest).slice(0, 4);
  const deck = useMemo(() => availableQuestions(QUIZ_TEMPLATES, state.quizRounds, me), [state.quizRounds, me]);
  const template = deck.find(item => item.id === templateId) ?? deck[0];
  const next = incoming[0];

  return (
    <div style={{ ...stack, overflowWrap: "anywhere" }}>
      {latest && <div role="status"><QuizResult round={latest} /></div>}

      {next && <Surface id={notificationTargetId("games", next.id)} background={colors.mintSoft} padding={16}>
        <div style={stack}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Badge label={`${partnerName} sana sordu`} background={colors.surfaceRaised} color={colors.green} />
            <span style={{ ...caption, marginLeft: "auto" }}>{incoming.length} soru bekliyor</span>
          </div>
          <strong style={{ fontSize: 16 }}>{next.question}</strong>
          <QuizChoices key={next.id} options={next.options} label="Tahminimi gönder" onSubmit={guess => {
            answerQuizRound(next.id, guess);
            setJustAnswered(next.id);
          }} />
        </div>
      </Surface>}

      <Surface padding={16}>
        <div style={stack}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>Soru sırası sende</h2>
            <Badge label="Doğru tahmin +5" background={colors.goldSoft} color={colors.gold} />
          </div>
          {template ? <>
            <p style={caption}>Kendi cevabını seç, {partnerName} tahmin etsin.</p>
            <Squircle radius={radii.md} background={colors.lavenderSoft}
              style={{ padding: 12, display: "flex", alignItems: "center", gap: 10 }}>
              <span aria-live="polite" style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 800, lineHeight: 1.45 }}>
                {template.question}
              </span>
              {deck.length > 1 && <Squircle as="button" radius={radii.button} background={colors.surface}
                aria-label="Başka bir soru seç" className="icon-button"
                onClick={() => setTemplateId(deck[(deck.indexOf(template) + 1) % deck.length].id)}>
                <Icon name="shuffle" size={24} />
              </Squircle>}
            </Squircle>
            <QuizChoices key={template.id} options={template.options} label="Soruyu gönder" onSubmit={secretAnswer => {
              createQuizRound({ question: template.question, options: template.options, secretAnswer });
              setTemplateId(null);
            }} />
          </> : <p style={caption}>Hazır soruların hepsi cevap bekliyor. İstersen kendi sorunu yazabilirsin.</p>}
          <Button variant="secondary" fullWidth icon="edit" onClick={() => setCustomOpen(true)}>Kendi sorunu yaz</Button>
        </div>
      </Surface>

      {pending.length > 0 && <Surface padding={16}>
        <div style={stack}>
          <strong style={{ fontSize: 15 }}>Cevap bekleyen soruların · {pending.length}</strong>
          {pending.slice(0, expanded ? pending.length : 2).map(round => <Squircle key={round.id}
            id={notificationTargetId("games", round.id)} radius={radii.button} background={colors.surfaceAlt}
            style={{ fontSize: 13, padding: 12, lineHeight: 1.55 }}>
            {round.question}
          </Squircle>)}
          {pending.length > 2 && <Button variant="ghost" onClick={() => setExpanded(value => !value)}>
            {expanded ? "Daha az göster" : "Tümünü göster"}
          </Button>}
        </div>
      </Surface>}

      {recent.length > 0 && <Surface padding={16}>
        <div style={stack}>
          <strong style={{ fontSize: 15 }}>Son tahminlerimiz</strong>
          {recent.map(round => <QuizResult key={round.id} round={round} />)}
        </div>
      </Surface>}
      <CustomQuestion open={customOpen} pending={pending} onSubmit={createQuizRound} onClose={() => setCustomOpen(false)} />
    </div>
  );
}
