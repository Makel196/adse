import { useState } from "react";
import type { ActivityItem } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { activityIdeas, activityLabels, hasActivity, type ActivityIdea } from "@/utils/activityIdeas";

const modes = { remote: "Uzaktan", together: "Yan yana" } as const;
type Mode = keyof typeof modes;
const backgrounds = {
  evde: colors.cardGold, disarida: colors.cardMint, romantik: colors.cardRose, yaratici: colors.cardLavender,
};

interface ActivityIdeasProps {
  activities: readonly ActivityItem[];
  onSave: (idea: ActivityIdea) => void;
}

export function ActivityIdeas({ activities, onSave }: ActivityIdeasProps) {
  const [mode, setMode] = useState<Mode>("remote");
  const [positions, setPositions] = useState(() => {
    const firstNew = (m: Mode) => Math.max(0, activityIdeas[m].findIndex((idea) => !hasActivity(activities, idea)));
    return { remote: firstNew("remote"), together: firstNew("together") };
  });
  const deck = activityIdeas[mode];
  const index = positions[mode];
  const idea = deck[index];
  const saved = hasActivity(activities, idea);

  function browse(step: number) {
    setPositions((previous) => ({ ...previous, [mode]: (previous[mode] + step + deck.length) % deck.length }));
  }

  return (
    <section aria-label="İkimiz için aktivite önerileri">
      <Surface background={backgrounds[idea.category]} padding={16} style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div role="group" aria-label="Buluşma şekli" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
          {(["remote", "together"] as const).map((option) => (
            <Squircle key={option} as="button" radius={radii.button} aria-pressed={mode === option}
              background={mode === option ? colors.surfaceRaised : "transparent"}
              onClick={() => setMode(option)}
              style={{ minHeight: 44, padding: "6px 4px", color: mode === option ? colors.primary : colors.ink,
                fontSize: 13, fontWeight: mode === option ? 800 : 600 }}>
              {modes[option]}
            </Squircle>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className="suggestion-heading">
            <Squircle as="span" radius={radii.md} background={colors.surfaceRaised} className="suggestion-icon" style={{ flexShrink: 0 }}>
              <Icon name={idea.icon} size={29} trigger={idea.suggestionKey} />
            </Squircle>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6, fontSize: 11, fontWeight: 700 }}>
                <span>{activityLabels[idea.category]} · {idea.minutes} dk</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{index + 1} / {deck.length}</span>
              </div>
              <h2 style={{ fontSize: 18, lineHeight: 1.35, letterSpacing: "-.4px" }}>{idea.title}</h2>
            </div>
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.55, color: colors.ink }}>{idea.description}</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center", gap: 8 }}>
          <Squircle as="button" aria-label="Önceki fikir" className="icon-button" radius={radii.button}
            background={colors.surfaceRaised} onClick={() => browse(-1)}>
            <Icon name="chevron-left" size={22} color={colors.ink} />
          </Squircle>
          <Button size="sm" fullWidth variant={saved ? "ghost" : "primary"} icon={saved ? "check" : "plus"}
            disabled={saved} style={{ paddingInline: 6, opacity: 1 }} onClick={() => onSave(idea)}>
            {saved ? "Listemizde" : "Listemize ekle"}
          </Button>
          <Squircle as="button" aria-label="Sonraki fikir" className="icon-button" radius={radii.button}
            background={colors.surfaceRaised} onClick={() => browse(1)}>
            <Icon name="chevron-right" size={22} color={colors.ink} />
          </Squircle>
        </div>
      </Surface>
    </section>
  );
}
