import { useId, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { colors } from "@/constants/theme";
import {
  getSoundSettings,
  playSound,
  subscribeSoundSettings,
  unlockSounds,
  updateSoundSettings,
  type SoundCue,
  type SoundTheme,
} from "@/services/soundService";

const THEMES: {
  id: SoundTheme;
  title: string;
  detail: string;
  icon: IconName;
}[] = [
  {
    id: "petal",
    title: "Minik Kalpler",
    detail: "Sıcacık ve neşeli",
    icon: "heart",
  },
  {
    id: "moonlight",
    title: "Ay Işığı",
    detail: "Biraz daha sakin",
    icon: "moon",
  },
];

const PREVIEWS: { cue: SoundCue; title: string; icon: IconName }[] = [
  { cue: "heart", title: "Özlem", icon: "heart" },
  { cue: "saving", title: "Kumbara", icon: "piggy" },
  { cue: "note", title: "Not", icon: "note" },
  { cue: "celebrate", title: "Kutlama", icon: "spark" },
];

export function SoundSettings() {
  const settings = useSyncExternalStore(
    subscribeSoundSettings,
    getSoundSettings,
    getSoundSettings,
  );
  const rangeId = useId();
  const titleId = useId();
  const volume = Math.round(settings.volume * 100);
  const canPreview = settings.enabled && settings.volume > 0;

  function preview(event: React.MouseEvent<HTMLButtonElement>, cue: SoundCue) {
    if (!event.isTrusted || !canPreview) return;
    unlockSounds();
    playSound(cue);
  }

  return (
    <Surface background={colors.lavenderSoft} padding={18}>
      <section
        aria-labelledby={titleId}
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flex: 1,
              minWidth: 0,
            }}
          >
            <span
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 39,
                height: 42,
                borderRadius: 15,
                background: colors.surfaceRaised,
                flexShrink: 0,
              }}
            >
              <Icon name="music" size={24} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h3
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: "-.5px",
                }}
              >
                İkimizin melodisi
              </h3>
              <p
                style={{
                  margin: "5px 0 0",
                  fontSize: 11,
                  color: colors.textSecondary,
                }}
              >
                {settings.enabled
                  ? "Küçük anlara tatlı bir ses."
                  : "Şu an sessizde."}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Uygulama sesleri"
            aria-checked={settings.enabled}
            onClick={() => updateSoundSettings({ enabled: !settings.enabled })}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 52,
              height: 44,
              padding: 0,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                display: "block",
                width: 46,
                height: 28,
                borderRadius: 99,
                background: settings.enabled ? colors.primary : colors.border,
                position: "relative",
                transition: "background 150ms ease",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 4,
                  left: settings.enabled ? 22 : 4,
                  width: 20,
                  height: 20,
                  borderRadius: 99,
                  background: colors.white,
                  boxShadow: "var(--shadow-card)",
                  transition: "left 150ms ease",
                }}
              />
            </span>
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <label htmlFor={rangeId} style={{ fontSize: 12, fontWeight: 700 }}>
            Ses seviyesi
          </label>
          <span
            aria-hidden="true"
            style={{ fontSize: 12, fontWeight: 800, color: colors.primary }}
          >
            %{volume}
          </span>
        </div>
        <input
          id={rangeId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume}
          aria-valuetext={`Yüzde ${volume}`}
          disabled={!settings.enabled}
          onChange={(event) =>
            updateSoundSettings({ volume: Number(event.target.value) / 100 })
          }
          style={{
            width: "100%",
            minHeight: 44,
            margin: "-12px 0 -4px",
            accentColor: colors.primary,
            cursor: settings.enabled ? "pointer" : "default",
            opacity: settings.enabled ? 1 : 0.45,
          }}
        />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
            gap: 9,
          }}
        >
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              aria-pressed={settings.theme === theme.id}
              disabled={!settings.enabled}
              onClick={(event) => {
                updateSoundSettings({ theme: theme.id });
                if (event.isTrusted && canPreview) {
                  unlockSounds();
                  playSound("welcome");
                }
              }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 8,
                minHeight: 96,
                padding: "13px 12px",
                borderRadius: 21,
                background:
                  settings.theme === theme.id
                    ? colors.surface
                    : colors.surfaceAlt,
                outline:
                  settings.theme === theme.id
                    ? `2px solid ${colors.lavender}`
                    : "2px solid transparent",
                outlineOffset: -2,
                opacity: settings.enabled ? 1 : 0.5,
                textAlign: "left",
                minWidth: 0,
              }}
            >
              <Icon name={theme.icon} size={23} />
              <strong style={{ fontSize: 12 }}>{theme.title}</strong>
              <span style={{ fontSize: 10, color: colors.textSecondary }}>
                {theme.detail}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!canPreview}
          onClick={(event) => preview(event, "welcome")}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            minHeight: 44,
            borderRadius: 17,
            background: colors.primary,
            color: colors.onPrimary,
            fontSize: 13,
            fontWeight: 700,
            opacity: canPreview ? 1 : 0.45,
          }}
        >
          <Icon name="music" size={20} /> Temayı dinle
        </button>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
            gap: 8,
          }}
        >
          {PREVIEWS.map((item) => (
            <button
              key={item.cue}
              type="button"
              aria-label={`${item.title} sesini dinle`}
              disabled={!canPreview}
              onClick={(event) => preview(event, item.cue)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                minHeight: 44,
                borderRadius: 16,
                background: colors.surfaceAlt,
                fontSize: 11,
                fontWeight: 700,
                color: colors.textSecondary,
                opacity: canPreview ? 1 : 0.45,
              }}
            >
              <Icon name={item.icon} size={19} />
              {item.title}
            </button>
          ))}
        </div>
      </section>
    </Surface>
  );
}
