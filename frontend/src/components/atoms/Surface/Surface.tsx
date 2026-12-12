import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii, shadows } from "@/constants/theme";
import type { SurfaceProps } from "./Surface.types";

/**
 * Kestrim 32px squircle kart yüzeyi.
 * Path: src/components/atoms/Surface/Surface.tsx
 */
export function Surface({
  id,
  children,
  background = colors.surface,
  radius = radii.card,
  padding = 18,
  style,
  onClick,
}: SurfaceProps) {
  return (
    <Squircle
      id={id}
      as={onClick ? "button" : "div"}
      onClick={onClick}
      radius={radius}
      background={background}
      borderColor={colors.border}
      borderWidth={0}
      style={{
        width: "100%",
        padding,
        boxShadow: shadows.card,
        textAlign: "left",
        ...style,
      }}
    >
      {children}
    </Squircle>
  );
}
