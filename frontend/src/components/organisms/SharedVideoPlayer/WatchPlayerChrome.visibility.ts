interface VisibilityEnvironment {
  schedule(callback: () => void, delay: number): number;
  cancel(timer: number): void;
  onChange(visible: boolean): void;
}

/** Fullscreen chrome sleeps only during uninterrupted playback, never during input. */
export function createWatchChromeVisibility(environment: VisibilityEnvironment) {
  let enabled = false;
  let disposed = false;
  let timer: number | undefined;
  const held = new Set<string>();
  function clear() {
    if (timer !== undefined) environment.cancel(timer);
    timer = undefined;
  }
  function arm() {
    clear();
    if (!disposed && enabled && !held.size) timer = environment.schedule(() => {
      timer = undefined;
      if (!disposed && enabled && !held.size) environment.onChange(false);
    }, 3000);
  }
  function reveal() {
    if (disposed) return;
    environment.onChange(true);
    arm();
  }
  return {
    update(next: boolean) { if (!disposed) { enabled = next; reveal(); } },
    reveal,
    hold(reason: string) { if (!disposed) { held.add(reason); clear(); environment.onChange(true); } },
    release(reason: string) { if (!disposed) { held.delete(reason); reveal(); } },
    dispose() { disposed = true; held.clear(); clear(); },
  };
}
