import { useId, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors } from "@/constants/theme";
import {
  getThemeSettings,
  setThemeMode,
  subscribeThemeSettings,
  type ThemeMode,
} from "@/services/themeService";

const OPTIONS: { mode: ThemeMode; label: string; icon: IconName }[] = [
  { mode: "light", label: "Açık", icon: "sun" },
  { mode: "dark", label: "Koyu", icon: "moon" },
  { mode: "system", label: "Sistem", icon: "settings" },
];

export function ThemeSettings({ compact = false }: { compact?: boolean }) {
  const settings = useSyncExternalStore(subscribeThemeSettings, getThemeSettings, getThemeSettings);
  const titleId = useId();
  return (
    <Surface background={colors.surfaceAlt} padding={compact ? 14 : 18}>
      <section aria-labelledby={titleId} style={{ display: "flex", flexDirection: "column", gap: compact ? 10 : 14 }}>
        <div>
          <h3 id={titleId} style={{ margin: 0, fontSize: compact ? 13 : 16, fontWeight: 800, color: colors.ink }}>
            Görünüm
          </h3>
          {!compact && <p style={{ margin: "5px 0 0", fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>
            Sana iyi gelen renklerde buluşalım. Sistem, telefonunun temasını takip eder.
          </p>}
        </div>
        <div role="group" aria-label="Uygulama teması" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 7 }}>
          {OPTIONS.map(({ mode, label, icon }) => {
            const selected = settings.mode === mode;
            return <Squircle
              as="button"
              radius={17}
              background={selected ? colors.primary : colors.surface}
              key={mode}
              type="button"
              aria-pressed={selected}
              onClick={() => setThemeMode(mode)}
              style={{ minWidth: 0, minHeight: 54, padding: "10px 5px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 5, color: selected ? colors.onPrimary : colors.ink, fontSize: 12, fontWeight: 800 }}
            >
              <Icon name={icon} size={20} color={selected ? colors.onPrimary : colors.textSecondary} />
              {label}
            </Squircle>;
          })}
        </div>
      </section>
    </Surface>
  );
}
