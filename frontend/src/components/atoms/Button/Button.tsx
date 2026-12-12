import { useState } from "react";
import { Icon } from "@/components/atoms/Icon";
import { Squircle } from "@/components/atoms/Squircle";
import { radii } from "@/constants/theme";
import { playSound, unlockSounds } from "@/services/soundService";
import { BUTTON_PALETTES, BUTTON_RADIUS, BUTTON_SIZES } from "./Button.styles";
import type { ButtonProps } from "./Button.types";

/**
 * Kestrim tarzı 24px squircle düğme.
 * Path: src/components/atoms/Button/Button.tsx
 * Usage: <Button variant="primary" icon="plus" onClick={handleSave}>Kaydet</Button>
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  active = false,
  onClick,
  icon,
  children,
  fullWidth = false,
  type = "button",
  style,
}: ButtonProps) {
  const palette = BUTTON_PALETTES[variant];
  const sizeStyle = BUTTON_SIZES[size];
  const isDisabled = disabled || loading;
  const [tap, setTap] = useState(0);

  return (
    <Squircle
      as="button"
      type={type}
      disabled={isDisabled}
      onClick={(e) => {
        if (e.isTrusted) unlockSounds();
        setTap((v) => v + 1);
        onClick?.(e as React.MouseEvent<HTMLButtonElement>);
        if (e.isTrusted) playSound("tap");
      }}
      radius={variant === "link" ? radii.xs : BUTTON_RADIUS}
      background={palette.bg}
      borderColor={active ? palette.fg : palette.border}
      borderWidth={palette.border === "transparent" && !active ? 0 : 1}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        width: fullWidth ? "100%" : undefined,
        color: palette.fg,
        fontWeight: 700,
        opacity: isDisabled ? 0.45 : 1,
        transition: "transform 120ms ease, opacity 150ms ease",
        ...sizeStyle,
        ...style,
      }}
    >
      {loading ? (
        <span style={{ fontSize: 13 }}>Yükleniyor...</span>
      ) : (
        <>
          <span style={{ lineHeight: 1.2 }}>{children}</span>
          {icon && (
            <Squircle
              as="span"
              radius={radii.xs}
              background={palette.iconBg}
              style={{
                width: 26,
                height: 26,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icon name={icon} size={16} trigger={tap} />
            </Squircle>
          )}
        </>
      )}
    </Squircle>
  );
}
