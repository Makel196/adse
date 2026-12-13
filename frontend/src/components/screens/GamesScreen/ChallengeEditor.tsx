import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Squircle } from "@/components/atoms/Squircle";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

const ideas = [
  {
    icon: "note", title: "Bir dize daha", targetScore: 5,
    description: "Birbirimize yazdığımız her dize bir puan. Beşinci dizede şiiri birlikte okuyalım.",
  },
  {
    icon: "camera", title: "Renk avı", targetScore: 3,
    description: "Bir renk seçelim. O renkteki her farklı nesnenin fotoğrafı bir puan.",
  },
  {
    icon: "music", title: "Şarkıyı bul", targetScore: 7,
    description: "Sırayla bir şarkı mırıldanalım. Doğru tahmin eden bir puan alır.",
  },
] as const;

export function ChallengeEditor({ onClose }: { onClose: () => void }) {
  const { addChallenge } = useAppStore();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [target, setTarget] = useState("10");
  const [icon, setIcon] = useState<IconName>("trophy");
  const [submitted, setSubmitted] = useState(false);
  const validTarget = /^[0-9]+$/.test(target) && Number(target) >= 1 && Number(target) <= 1_000_000;

  function applyIdea(idea: typeof ideas[number]) {
    setIcon(idea.icon);
    setTitle(idea.title);
    setDescription(idea.description);
    setTarget(String(idea.targetScore));
    setSubmitted(false);
  }

  function save() {
    setSubmitted(true);
    if (!title.trim() || !validTarget) return;
    addChallenge({ title: title.trim(), description: description.trim(), icon, targetScore: Number(target) });
    onClose();
  }

  return (
    <BottomSheet open title="Yeni yarışma" onClose={onClose}>
      <div style={{ display: "grid", gap: 8 }}>
        <strong style={{ fontSize: 13 }}>Bir fikirden başla</strong>
        <div role="group" aria-label="Yarışma fikirleri" style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
          {ideas.map((idea) => (
            <Squircle as="button" key={idea.icon} radius={radii.button}
              background={icon === idea.icon ? colors.primarySoft : colors.surfaceAlt}
              aria-pressed={icon === idea.icon} onClick={() => applyIdea(idea)}
              style={{ minHeight: 72, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                gap: 5, padding: 6, color: icon === idea.icon ? colors.primary : colors.ink, fontSize: 12, fontWeight: 700 }}>
              <Icon name={idea.icon} size={22} />
              {idea.title}
            </Squircle>
          ))}
        </div>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); save(); }} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 14 }}>
        <Input label="Yarışmanın adı" value={title} onChange={setTitle} placeholder="Örn. Kitap kurdu" maxLength={80}
          error={submitted && !title.trim() ? "Yarışmaya bir ad ver." : undefined} />
        <Input label="Kural veya ödül (isteğe bağlı)" multiline rows={3} value={description} onChange={setDescription}
          placeholder="Her bölüm bir puan. Kahveler kaybedenden!" maxLength={400} />
        <Input label="Hedef puan" value={target} onChange={setTarget} variant="number" placeholder="10"
          error={submitted && !validTarget ? "1 ile 1.000.000 arasında bir tam sayı gir." : undefined} />
        <Button fullWidth icon="trophy" type="submit">Yarışmayı başlat</Button>
      </form>
    </BottomSheet>
  );
}
