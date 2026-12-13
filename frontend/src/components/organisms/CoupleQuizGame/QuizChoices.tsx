import { useState } from "react";
import type { QuizRound } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { Squircle } from "@/components/atoms/Squircle";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { quizDraftError } from "@/utils/miniGameRules";

interface AnswerOptions {
  options: string[];
  label: string;
  onSubmit: (answer: string) => void;
}

export function QuizChoices({ options, label, onSubmit }: AnswerOptions) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div role="group" aria-label="Cevap seçenekleri" style={{ display: "grid",
        gridTemplateColumns: options.length === 3 || options.some(option => option.length > 34)
          ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        {options.map((option, index) => (
          <Squircle key={index} as="button" radius={radii.button} aria-pressed={selected === option}
            onClick={() => setSelected(option)}
            background={selected === option ? colors.primarySoft : colors.surfaceRaised}
            borderWidth={selected === option ? 2 : 1}
            borderColor={selected === option ? colors.primary : colors.border}
            style={{ minHeight: 48, minWidth: 0, padding: "10px 8px", lineHeight: 1.45, fontSize: 13, fontWeight: 700,
              overflowWrap: "anywhere", color: selected === option ? colors.primary : colors.ink }}>
            {option}
          </Squircle>
        ))}
      </div>
      <Button fullWidth icon="heart" disabled={!selected} onClick={() => {
        if (!selected || !options.includes(selected)) return;
        setSelected(null);
        onSubmit(selected);
      }}>{label}</Button>
    </div>
  );
}

interface CustomQuestionProps {
  open: boolean;
  pending: QuizRound[];
  onSubmit: (draft: Pick<QuizRound, "question" | "options" | "secretAnswer">) => void;
  onClose: () => void;
}

export function CustomQuestion({ open, pending, onSubmit, onClose }: CustomQuestionProps) {
  const [question, setQuestion] = useState("");
  const [entries, setEntries] = useState(["", ""]);
  const options = entries.map(text => text.trim()).filter(Boolean);
  const error = quizDraftError(question, options, pending);

  return (
    <BottomSheet open={open} title="Kendi sorunu yaz" onClose={onClose}>
      <Input label="Sorun" value={question} onChange={setQuestion} maxLength={160}
        multiline rows={2} placeholder="İlk buluşmamızda en çok neye güldüm?" />
      {entries.map((entry, index) => <Input key={index} label={`${index + 1}. seçenek${index > 1 ? " (isteğe bağlı)" : ""}`}
        maxLength={60} value={entry}
        onChange={text => setEntries(previous => previous.map((value, i) => i === index ? text : value))} />)}
      {entries.length < 4 && <Button variant="secondary" icon="plus" fullWidth
        onClick={() => setEntries(previous => [...previous, ""])}>Seçenek ekle</Button>}
      <p role="status" style={{ fontSize: 13, margin: 0, lineHeight: 1.5, color: colors.textSecondary }}>
        {error ?? "Kendi cevabını seç, sonra soruyu gönder."}
      </p>
      {!error && <QuizChoices key={JSON.stringify(options)} options={options} label="Soruyu gönder"
        onSubmit={secretAnswer => {
          onSubmit({ question: question.trim(), options, secretAnswer });
          setQuestion("");
          setEntries(["", ""]);
          onClose();
        }} />}
    </BottomSheet>
  );
}
