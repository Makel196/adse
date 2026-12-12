import { useEffect } from "react";
import { stopSounds, unlockSounds } from "@/services/soundService";

/** Unlock mobile audio from a real gesture; typing and mounting never make noise. */
export function useSoundInteractions(): void {
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (event.isTrusted && event.button === 0) unlockSounds();
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        !event.isTrusted ||
        event.repeat ||
        (event.key !== "Enter" && event.key !== " ")
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']"))
      )
        return;
      unlockSounds();
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("pagehide", stopSounds);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pagehide", stopSounds);
    };
  }, []);
}
