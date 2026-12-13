import { cornerSmoothing, radii } from "@/constants/theme";
import { getSquircleGeometry } from "@/utils/squircleGeometry";

/** Decorative cards inside the launch and update illustrations use SVG coordinates. */
export function SceneTile({ width, height, fill }: { width: number; height: number; fill: string }) {
  const geometry = getSquircleGeometry(width, height, radii.md, cornerSmoothing);
  return geometry ? <path d={geometry.path} fill={fill} /> : null;
}
