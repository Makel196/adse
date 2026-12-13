import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { playSound } from "@/services/soundService";
import { hasActivity } from "@/utils/activityIdeas";
import { drawTask, wheelRotation } from "@/utils/miniGameRules";
import type { SpinDecisionWheelProps, WheelSection, WheelTask } from "./SpinDecisionWheel.types";

const palette = [colors.cardRose, colors.cardGold, colors.cardLavender, colors.cardMint];
const spinTime = 1600;

function Wheel({ sections, rotation, reduced }: { sections: WheelSection[]; rotation: number; reduced: boolean }) {
  const angle = 360 / sections.length;
  const transition = reduced ? "none" : `transform ${spinTime}ms cubic-bezier(.18,.72,.16,1)`;
  return (
    <div aria-hidden="true" style={{ width: "min(188px, 90%)", aspectRatio: "1", margin: "8px auto 0",
      position: "relative", display: "grid", placeItems: "center" }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        <g style={{ transformOrigin: "50% 50%", transform: `rotate(${rotation}deg)`, transition }}>
          {sections.map(({ icon }, index) => (
            <circle key={icon} cx="50" cy="50" r="25" strokeWidth="50" fill="none"
              stroke={palette[index % palette.length]} pathLength={sections.length} strokeDasharray={`1 ${sections.length - 1}`}
              transform={`rotate(${(index - .5) * angle - 90} 50 50)`} />
          ))}
        </g>
      </svg>
      {sections.map(({ icon }, index) => {
        const turn = rotation + index * angle;
        return <div key={icon} style={{ position: "absolute", height: "68%", width: 0, top: "16%", left: "50%",
          transform: `rotate(${turn}deg)`, transition }}>
          <Icon name={icon} animate="none" size={26}
            style={{ position: "absolute", top: 0, left: 0, transform: `translate(-50%, -50%) rotate(${-turn}deg)`, transition }} />
        </div>;
      })}
      <Squircle radius={radii.card} background={colors.surface} style={{ padding: 10, display: "flex" }}>
        <Icon name="spark" size={28} trigger={rotation} />
      </Squircle>
      <svg width="24" height="20" viewBox="0 0 24 20" style={{ position: "absolute", top: -8 }}>
        <path fill={colors.primary} d="M3 5Q1 1 6 1H18Q23 1 21 5L14 17Q12 20 10 17Z" />
      </svg>
    </div>
  );
}

export function SpinDecisionWheel({ title, subtitle, items, buttonLabel = "Çarkı çevir" }: SpinDecisionWheelProps) {
  const { state, addActivity } = useAppStore();
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [seen, setSeen] = useState<WheelTask[]>([]);
  const timer = useRef<number | null>(null);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const tasks = items.flatMap(section => section.tasks);
  const selected = seen.at(-1);
  const section = selected && items.find(item => item.tasks.includes(selected));
  const draft = selected && section && { ...selected, category: section.category };
  const saved = draft && hasActivity(state.activities, draft);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  function spin() {
    if (!tasks.length || timer.current !== null) return;
    const next = drawTask(tasks, seen);
    const index = items.findIndex(item => item.tasks.includes(next.at(-1)!));
    setSpinning(true);
    setRotation(previous => wheelRotation(previous, index, items.length));
    playSound("turn");
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setSeen(next);
      setSpinning(false);
      playSound("success");
    }, reduced ? 0 : spinTime);
  }

  return (
    <Surface padding={16}>
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0,1fr)" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>{title}</h2>
          <p style={{ margin: "5px 0 0", fontSize: 13, color: colors.textSecondary, lineHeight: 1.55 }}>{subtitle}</p>
        </div>
        {!!items.length && <Wheel sections={items} rotation={rotation} reduced={reduced} />}
        <Squircle radius={radii.md} background={draft && !spinning ? colors.mintSoft : colors.surfaceAlt}
          role="status" aria-live="polite" aria-atomic="true"
          style={{ minHeight: 94, display: "grid", alignContent: "center", gap: 6, padding: 14, textAlign: "center" }}>
          <strong style={{ fontSize: 15 }}>
            {spinning ? "Çark dönüyor…" : draft?.title ?? "Sırada nasıl bir sürpriz var?"}
          </strong>
          <span style={{ fontSize: 13, lineHeight: 1.55, color: colors.textSecondary }}>
            {spinning ? "Az kaldı…" : draft?.description ?? `${tasks.length} küçük görevden birini çek. İstersen ortak planlarınıza ekle.`}
          </span>
        </Squircle>
        {draft && !spinning && <Button icon={saved ? "check" : "plus"} disabled={saved} fullWidth
          style={{ opacity: 1 }} onClick={() => addActivity(draft)}>
          {saved ? "Planlarımızda" : "Planlarımıza ekle"}
        </Button>}
        <Button fullWidth variant={draft ? "secondary" : "primary"} icon="shuffle" disabled={spinning || !tasks.length} onClick={spin}>
          {spinning ? "Dönüyor…" : draft ? "Tekrar çevir" : buttonLabel}
        </Button>
      </div>
    </Surface>
  );
}
