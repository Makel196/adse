import type { CSSProperties } from "react";

export const PLAYER_ROSE = "#f6a0bc";
export const PLAYER_TEXT = "#fff5f8";
export const PLAYER_MUTED = "#c5b9c8";

export const playerChromeStyles: Record<string, CSSProperties> = {
  panel: { width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 10, padding: "12px 14px", color: PLAYER_TEXT, background: "#19141e" },
  overlay: { position: "absolute", inset: 0, justifyContent: "flex-end", padding: "12px 14px", background: "linear-gradient(180deg,rgba(16,12,20,0.1) 0%,transparent 25%,rgba(16,12,20,0.88) 100%)" },
  row: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 },
  transport: { display: "flex", justifyContent: "center", alignItems: "center", gap: 18, margin: "auto 0" },
  button: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, minWidth: 44, padding: 0, color: PLAYER_TEXT, flexShrink: 0 },
  primary: { width: 52, height: 52, minWidth: 52, color: "#301620" },
  range: { width: "100%", minWidth: 0, minHeight: 28, margin: 0, accentColor: PLAYER_ROSE, cursor: "pointer" },
  caption: { margin: 0, fontSize: 11, lineHeight: 1.5, color: PLAYER_MUTED },
  clock: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: PLAYER_MUTED },
};
