import type { CSSProperties } from "react";

export const PLAYER_ROSE = "#f6a0bc";
export const PLAYER_TEXT = "#fff5f8";
export const PLAYER_MUTED = "#c5b9c8";

export const playerChromeStyles: Record<string, CSSProperties> = {
  panel: { position: "relative", width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 6, padding: "12px", color: PLAYER_TEXT, background: "#19141e" },
  overlay: { position: "absolute", inset: 0, justifyContent: "flex-end", padding: "12px 14px", background: "linear-gradient(180deg,rgba(16,12,20,0.1) 0%,transparent 25%,rgba(16,12,20,0.88) 100%)" },
  row: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 },
  transport: { display: "flex", justifyContent: "center", alignItems: "center", gap: 24, minHeight: 64, flexShrink: 0 },
  button: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, minWidth: 44, padding: 0, color: PLAYER_TEXT, flexShrink: 0 },
  primary: { width: 56, height: 56, minWidth: 56, color: "#301620" },
  range: { width: "100%", minWidth: 0, height: 44, margin: 0, accentColor: PLAYER_ROSE, cursor: "pointer" },
  secondary: { display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8, width: "100%", maxWidth: 392, marginInline: "auto", minWidth: 0, flexShrink: 0 },
  secondaryButton: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, width: "100%", height: 52, minWidth: 0, padding: "4px", fontSize: 10, fontWeight: 600, color: PLAYER_MUTED },
  menu: { width: "100%", minWidth: 0, padding: 10, color: PLAYER_TEXT, background: "#27202e" },
  menuOverlay: { position: "absolute", left: 12, right: 12, top: "50%", transform: "translateY(-50%)", marginInline: "auto", maxWidth: 340, zIndex: 2, maxHeight: "calc(100% - 16px)", overflowY: "auto", overscrollBehavior: "contain" },
  menuChoices: { display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 8, minWidth: 0 },
  caption: { margin: 0, fontSize: 11, lineHeight: 1.5, color: PLAYER_MUTED },
  clock: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: PLAYER_MUTED },
};
