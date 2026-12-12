import { useEffect } from "react";
import { playSound, stopSounds, unlockSounds } from "@/services/soundService";
import { getInteractionSound } from "@/utils/soundInteraction";

/** A completed, trusted click covers touch, keyboard and assistive activation. */
export function useSoundInteractions(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.button !== 0) return;
      const cue = getInteractionSound(event.target);
      if (!cue) return;
      unlockSounds();
      playSound(cue);
    };
    // Capture runs before component handlers, so success/preview cues can replace
    // the generic tap and stopPropagation cannot silence a real control.
    document.addEventListener("click", onClick, true);
    window.addEventListener("pagehide", stopSounds);
    window.addEventListener("adse-app-hidden", stopSounds);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pagehide", stopSounds);
      window.removeEventListener("adse-app-hidden", stopSounds);
    };
  }, []);
}
