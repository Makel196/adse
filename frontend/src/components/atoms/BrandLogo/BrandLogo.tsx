import type { BrandLogoProps } from "./BrandLogo.types";

export function BrandLogo({
  size = 40,
  animated = false,
  mode,
}: BrandLogoProps) {
  return (
    <img
      src="./icons/icon.svg"
      width={size}
      height={size}
      alt="Adil ve Sevgi, birbirine sarılan iki arkadaş"
      className={mode === "intro" || animated ? "brand-arrive" : undefined}
      style={{ display: "block", flexShrink: 0, borderRadius: size * 0.29 }}
    />
  );
}
