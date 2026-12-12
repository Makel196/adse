import { useState } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import type { ScreenHeadingProps } from "./ScreenHeading.types";

/**
 * Kestrim tarzı eyebrow rozetli sayfa başlığı ve soft ikon kutusu.
 * Path: src/components/molecules/ScreenHeading/ScreenHeading.tsx
 */
export function ScreenHeading({
  eyebrow,
  title,
  subtitle,
  icon,
  iconBg = colors.mintSoft,
}: ScreenHeadingProps) {
  const [replay, setReplay] = useState(0);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
        <Squircle
          radius={radii.xs}
          background={colors.mintSoft}
          style={{
            display: "inline-flex",
            alignItems: "center",
            alignSelf: "flex-start",
            gap: 6,
            padding: "4px 10px",
          }}
        >
          <Squircle
            as="span"
            radius={2.5}
            background={colors.secondary}
            style={{
              width: 5,
              height: 5,
            }}
          />
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: 1.4,
              color: colors.secondary,
            }}
          >
            {eyebrow}
          </span>
        </Squircle>

        <h1
          style={{
            margin: 0,
            fontSize: 28,
            lineHeight: 1.18,
            fontWeight: 800,
            letterSpacing: "-1.1px",
            color: colors.ink,
          }}
        >
          {title}
        </h1>

        {subtitle && (
          <p
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.45,
              fontWeight: 500,
              color: colors.textSecondary,
            }}
          >
            {subtitle}
          </p>
        )}
      </div>

      <Squircle
        as="button"
        onClick={() => setReplay((v) => v + 1)}
        aria-label={`${title} ikonu`}
        radius={radii.md}
        background={iconBg}
        style={{
          width: 52,
          height: 52,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 4,
        }}
      >
        <Icon name={icon} size={28} animate="once" trigger={replay} />
      </Squircle>
    </div>
  );
}
