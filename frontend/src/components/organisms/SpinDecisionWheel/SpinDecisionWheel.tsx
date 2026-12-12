import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { colors, radii } from "@/constants/theme";
import { playSound } from "@/services/soundService";
import type { SpinDecisionWheelProps } from "./SpinDecisionWheel.types";

/**
 * Yumuşak animasyonlu sürpriz görev / karar çarkı.
 * Path: src/components/organisms/SpinDecisionWheel/SpinDecisionWheel.tsx
 */
export function SpinDecisionWheel({
  title,
  subtitle,
  items,
  buttonLabel = "Çarkı Çevir",
}: SpinDecisionWheelProps) {
  const [spinning, setSpinning] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, []);

  function spin() {
    if (items.length === 0 || spinning) return;
    setSpinning(true);
    playSound("turn");
    let ticks = 0;
    const maxTicks = 14;
    if (intervalRef.current) window.clearInterval(intervalRef.current);

    intervalRef.current = window.setInterval(() => {
      const randomItem = items[Math.floor(Math.random() * items.length)];
      setSelected(randomItem);
      ticks += 1;
      if (ticks >= maxTicks) {
        if (intervalRef.current) window.clearInterval(intervalRef.current);
        setSpinning(false);
        playSound("success");
      }
    }, 85);
  }

  return (
    <Surface radius={radii.card} padding={18}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
              {title}
            </span>
            <span style={{ fontSize: 12, color: colors.textSecondary }}>
              {subtitle}
            </span>
          </div>
          <Icon name="dice" size={26} />
        </div>

        <Squircle
          radius={radii.lg}
          background={selected ? colors.coralSoft : colors.surfaceAlt}
          borderColor={colors.border}
          borderWidth={1}
          style={{
            minHeight: 96,
            padding: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
          }}
        >
          <span
            style={{
              fontSize: 15,
              fontWeight: 800,
              lineHeight: 1.4,
              color: colors.ink,
            }}
          >
            {selected ?? "Sürpriz görev veya seçim çekmek için dokun!"}
          </span>
        </Squircle>

        <Button
          variant="primary"
          fullWidth
          icon="shuffle"
          loading={spinning}
          onClick={spin}
        >
          {buttonLabel}
        </Button>
      </div>
    </Surface>
  );
}
