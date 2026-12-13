import { useEffect, useRef } from "react";

interface NotificationDestination {
  id: string;
  category: string;
  entityId?: string;
}

export const NOTIFICATION_RECORD_MISSING = "Bu kayıt şu an listede görünmüyor. Diğer kayıtlara göz atabilirsin.";

export function notificationTargetId(category: string, entityId: string): string {
  return `notification-record-${category}-${Array.from(entityId, (character) => character.codePointAt(0)!.toString(16)).join("-")}`;
}

/** Wait for the selected list/filter to render, then reveal the existing record. */
export function useNotificationTarget(
  destination: NotificationDestination | null,
  category: string,
  exists: boolean,
  ready = true,
): boolean {
  const handled = useRef<NotificationDestination | null>(null);
  const eventId = destination?.id;
  const entityId = destination?.category === category && typeof destination.entityId === "string" &&
    destination.entityId.length > 0 && destination.entityId.length <= 200 ? destination.entityId : null;
  useEffect(() => {
    if (!eventId || !entityId || !exists || !ready || handled.current === destination) return;
    let element: HTMLElement | null = null;
    let timer: number | undefined;
    let restoreClip: (() => void) | undefined;
    const clearHighlight = () => {
      element?.classList.remove("notification-record-highlight");
      restoreClip?.();
      restoreClip = undefined;
    };
    const frame = window.requestAnimationFrame(() => {
      element = document.getElementById(notificationTargetId(category, entityId));
      if (!element) return;
      handled.current = destination;
      let reduced = false;
      try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* Use the normal entrance. */ }
      element.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
      const paint = element.querySelector(":scope > .squircle-paint");
      const ring = paint?.querySelector(":scope > .squircle-focus-ring");
      const clip = paint?.querySelector("defs > clipPath[id]");
      if (ring && clip?.id) {
        // Keep the centered SVG stroke inside this card's exact, live squircle curve.
        const previous = ring.getAttribute("clip-path");
        ring.setAttribute("clip-path", `url(#${clip.id})`);
        restoreClip = () => {
          if (previous === null) ring.removeAttribute("clip-path");
          else ring.setAttribute("clip-path", previous);
        };
      }
      element.classList.add("notification-record-highlight");
      timer = window.setTimeout(clearHighlight, 1800);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (timer !== undefined) window.clearTimeout(timer);
      clearHighlight();
    };
  }, [destination, eventId, entityId, category, exists, ready]);
  return !!entityId && ready && !exists;
}
