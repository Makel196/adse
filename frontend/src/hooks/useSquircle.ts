import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cornerSmoothing } from "@/constants/theme";
import { getSquircleGeometry, type SquircleGeometry } from "@/utils/squircleGeometry";

/**
 * Elemanın padding dahil tam border-box ölçüsünü (getBoundingClientRect) takip eder.
 * Dinamik mount/unmount edilen bileşenlerde (BottomSheet vb.) observer'ı güvenli yeniler.
 */
export function useSquircle(radius: number) {
  const observerRef = useRef<ResizeObserver | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const measureNode = useCallback((node: HTMLElement) => {
    const rect = node.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width > 0 && height > 0) {
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    }
  }, []);

  const attachRef = useCallback(
    (node: HTMLElement | null) => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      if (!node) return;
      measureNode(node);

      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => {
          measureNode(node);
        });
        observer.observe(node);
        observerRef.current = observer;
      }
    },
    [measureNode],
  );

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, []);

  const geometry: SquircleGeometry | null = useMemo(
    () => getSquircleGeometry(size.width, size.height, radius, cornerSmoothing),
    [size.width, size.height, radius],
  );

  return { attachRef, geometry };
}
