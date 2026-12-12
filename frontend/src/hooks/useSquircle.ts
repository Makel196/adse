import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cornerSmoothing } from "@/constants/theme";
import { getSquircleGeometry, type SquircleGeometry } from "@/utils/squircleGeometry";

export function useSquircle(radius: number) {
  const ref = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const attachRef = useCallback((node: HTMLElement | null) => {
    ref.current = node;
    if (node) {
      const rect = node.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width > 0 && height > 0) {
        setSize((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height },
        );
      }
    }
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const geometry: SquircleGeometry | null = useMemo(
    () => getSquircleGeometry(size.width, size.height, radius, cornerSmoothing),
    [size.width, size.height, radius],
  );

  return { attachRef, geometry };
}
