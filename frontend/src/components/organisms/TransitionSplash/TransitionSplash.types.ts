import type { PartnerId } from "@shared/types";

export interface TransitionSplashProps {
  visible: boolean;
  variant: "welcome" | "updating" | "syncing";
  partner?: PartnerId;
  displayName?: string;
  subtitle?: string;
}
