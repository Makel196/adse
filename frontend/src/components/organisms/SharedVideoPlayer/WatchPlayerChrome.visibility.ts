interface VisibilityEnvironment {
  schedule(callback: () => void, delay: number): number;
  cancel(timer: number): void;
  onChange(visible: boolean): void;
}

/** Controls drawn over video fade only during uninterrupted playback, never during input. */
export function createWatchChromeVisibility(environment: VisibilityEnvironment) {
  let enabled = false;
  let manualEnabled = false;
  let visible = true;
  let manuallyHidden = false;
  let disposed = false;
  let timer: number | undefined;
  const held = new Set<string>();
  function clear() {
    if (timer !== undefined) environment.cancel(timer);
    timer = undefined;
  }
  function arm() {
    clear();
    if (!disposed && visible && enabled && !held.size) timer = environment.schedule(() => {
      timer = undefined;
      if (!disposed && enabled && !held.size) { visible = false; environment.onChange(false); }
    }, 3000);
  }
  function reveal() {
    if (disposed) return;
    manuallyHidden = false;
    visible = true;
    environment.onChange(true);
    arm();
  }
  return {
    update(next: boolean, allowManual = next) {
      if (disposed) return;
      const changed = enabled !== next || manualEnabled !== allowManual;
      enabled = next; manualEnabled = allowManual;
      if (!manualEnabled || changed && !manuallyHidden) reveal();
    },
    reveal,
    isVisible: () => visible,
    canToggle: () => !disposed && manualEnabled && !held.size,
    toggle() {
      if (disposed || !manualEnabled || held.size) return false;
      if (!visible) reveal();
      else { clear(); manuallyHidden = true; visible = false; environment.onChange(false); }
      return true;
    },
    hold(reason: string, show = true) { if (!disposed) { held.add(reason); clear(); if (show) reveal(); } },
    release(reason: string, show = true) {
      if (disposed || !held.delete(reason)) return;
      if (show) reveal(); else arm();
    },
    dispose() { disposed = true; held.clear(); clear(); },
  };
}
