import { getSvgPath } from "figma-squircle";

export interface SquircleGeometry {
  width: number;
  height: number;
  radius: number;
  circular: boolean;
  path: string;
}

const CACHE_LIMIT = 256;
const cache = new Map<string, SquircleGeometry>();

/** Kestrim ile birebir paylaşılan bounded squircle geometri önbelleği. */
export function getSquircleGeometry(
  width: number,
  height: number,
  radius: number,
  smoothing = 0.6,
): SquircleGeometry | null {
  if (
    ![width, height, radius, smoothing].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    radius <= 0
  ) {
    return null;
  }

  const cornerRadius = Math.min(radius, Math.min(width, height) / 2);
  const circular = false;
  const key = `${width}:${height}:${cornerRadius}:${smoothing}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const geometry: SquircleGeometry = {
    width,
    height,
    radius: cornerRadius,
    circular,
    path: getSvgPath({
      width,
      height,
      cornerRadius,
      cornerSmoothing: smoothing,
      preserveSmoothing: true,
    }),
  };

  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, geometry);
  return geometry;
}
