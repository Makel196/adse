import type { ReactNode } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import type { SharedPlayerChrome } from "./SharedVideoPlayer.types";
import { PLAYER_MUTED, PLAYER_ROSE, playerChromeStyles as styles } from "./WatchPlayerChrome.styles";

export interface WatchPlayerChromeProps {
  chrome: SharedPlayerChrome;
  canControl?: boolean;
  connected?: boolean;
  fullscreen?: boolean;
  onFullscreen?: () => void;
  visible?: boolean;
  overlay?: boolean;
}

const bounded = (value: number, max: number) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
function clock(value: number) {
  const seconds = Math.floor(bounded(value, 7 * 86400));
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ""}${String(Math.floor(seconds / 60) % 60).padStart(hours ? 2 : 1, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
type Glyph = "play" | "pause" | "back" | "forward" | "volume" | "sync" | "cast" | "expand" | "collapse" | "bell";
function Glyph({ name }: { name: Glyph }) {
  const paths: Partial<Record<Glyph, ReactNode>> = {
    play: <path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none" />,
    pause: <><rect x="6" y="5" width="4" height="14" rx="1.3" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1.3" fill="currentColor" stroke="none" /></>,
    volume: <><path d="m11 5-6 4H2v6h3l6 4Z" /><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /></>,
    sync: <><path d="M20 10a8 8 0 0 0-14-5L3 8m0-5v5h5M4 14a8 8 0 0 0 14 5l3-3m0 5v-5h-5" /></>,
    cast: <><path d="M3 8V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M2 12a10 10 0 0 1 10 10M2 17a5 5 0 0 1 5 5" /><circle cx="2" cy="22" r="1" fill="currentColor" stroke="none" /></>,
    expand: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
    collapse: <path d="M3 8h5V3m8 0v5h5M8 21v-5H3m13 5v-5h5" />,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  };
  return <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {name === "back" || name === "forward" ? <><path d={name === "back" ? "M4 8a9 9 0 1 1-1 8M4 3v5h5" : "M20 8a9 9 0 1 0 1 8m-1-13v5h-5"} /><text x="12" y="16" textAnchor="middle" fontSize="9" fontWeight="800" fill="currentColor" stroke="none">10</text></> : paths[name]}
  </svg>;
}

export function WatchPlayerChrome({ chrome, canControl = true, connected = true, fullscreen = false, onFullscreen, visible = true, overlay = false }: WatchPlayerChromeProps) {
  const total = bounded(chrome.duration, 7 * 86400);
  const cursor = bounded(chrome.position, total);
  const volume = bounded(chrome.volume, 100);
  const rate = Number.isFinite(chrome.rate) ? Math.max(0.25, Math.min(2, chrome.rate)) : 1;
  const rates = [0.75, 1, 1.25, 1.5, 2];
  const controlReady = visible && chrome.ready && connected;
  const transportReady = controlReady && canControl && !chrome.localPlaybackRequired;
  const button = (label: string, glyph: Glyph, onClick: () => void, disabled = false, primary = false, pressed?: boolean) => <Squircle
    as="button" radius={12} background={primary ? PLAYER_ROSE : "rgba(255,255,255,0.09)"} aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled || !visible} onClick={onClick} style={{ ...styles.button, ...(primary && overlay ? styles.primary : {}), ...(primary ? { color: "#301620" } : {}), ...(pressed ? { color: PLAYER_ROSE } : {}), opacity: disabled ? 0.4 : 1 }}>
    <Glyph name={glyph} />
  </Squircle>;
  const brand = <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.18em", color: PLAYER_MUTED }}>ADSE<span style={{ color: PLAYER_ROSE }}> ·</span></span>;
  const localActions = <div style={styles.row}>{button("TV’ye ekranı yansıt", "cast", chrome.onCast)}
    {onFullscreen && button(fullscreen ? "Tam ekrandan çık" : "Bu telefonda tam ekran", fullscreen ? "collapse" : "expand", onFullscreen)}</div>;
  const transport = chrome.localPlaybackRequired ? <Squircle as="button" radius={12} background={PLAYER_ROSE} aria-label="Bu telefonda izlemeyi etkinleştir" disabled={!visible || !connected} onClick={chrome.onEnableLocalPlayback}
      style={{ minHeight: 44, padding: "10px 12px", color: "#301620", fontSize: 12, fontWeight: 800 }}>Bu telefonda izlemeyi etkinleştir</Squircle>
      : canControl ? <div style={{ ...styles.transport, gap: overlay ? 18 : 8 }} data-player-transport>
        {button("10 saniye geri", "back", () => chrome.onSeek(bounded(cursor - 10, total)), !transportReady || !total)}
        {button(chrome.playing ? "Duraklat" : "Birlikte başlat", chrome.playing ? "pause" : "play", chrome.onTogglePlayback, !transportReady, true)}
        {button("10 saniye ileri", "forward", () => chrome.onSeek(bounded(cursor + 10, total)), !transportReady || !total)}
      </div> : <p style={{ ...styles.caption, textAlign: overlay ? "center" : "left" }}>Oynatmayı odanın yöneticisi kontrol ediyor.</p>;
  return <div data-watch-player-chrome data-player-overlay={overlay || undefined} role="group" aria-label="ADSE oynatıcı kontrolleri"
    aria-hidden={!visible} inert={!visible} style={{ ...styles.panel, ...(overlay ? styles.overlay : { padding: "8px 12px", gap: 8 }), opacity: visible ? 1 : 0, visibility: visible ? "visible" : "hidden", pointerEvents: visible ? "auto" : "none", transition: "opacity 180ms ease" }}>
    {overlay ? <><div style={{ ...styles.row, justifyContent: "space-between", marginBottom: "auto" }}>{brand}{localActions}</div>{transport}</>
      : <div style={{ ...styles.row, justifyContent: "space-between" }}>{transport}{localActions}</div>}
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={styles.clock}><span>{clock(cursor)}</span>{!overlay && brand}<span>{clock(total)}</span></div>
      <input type="range" min={0} max={Math.max(1, total)} step={1} value={cursor} aria-label="Video zamanı" aria-valuetext={`${clock(cursor)} / ${clock(total)}`}
        disabled={!transportReady || !total} onChange={event => chrome.onSeek(bounded(Number(event.currentTarget.value), total))} style={styles.range} />
    </div>
    <div style={styles.row}>
      <span aria-hidden="true" style={{ color: PLAYER_MUTED, display: "flex", flexShrink: 0 }}><Glyph name="volume" /></span>
      <input type="range" min={0} max={100} step={1} value={volume} aria-label="Video ses seviyesi" aria-valuetext={`${Math.round(volume)}%`}
        disabled={!visible} onChange={event => chrome.onVolumeChange(bounded(Number(event.currentTarget.value), 100))} style={{ ...styles.range, flex: 1, minHeight: 44 }} />
      {canControl ? <Squircle as="span" radius={12} background="#302634" style={{ width: 68, height: 44, flexShrink: 0, display: "flex", alignItems: "center" }}><select aria-label="Video hızı" value={rate} disabled={!transportReady} onChange={event => {
        const next = Number(event.currentTarget.value); if (rates.includes(next)) chrome.onRateChange(next);
      }} style={{ width: "100%", height: 44, minWidth: 0, padding: "0 5px", border: 0, background: "transparent", color: "#fff5f8", fontSize: 12, fontWeight: 700 }}>
        {!rates.includes(rate) && <option value={rate}>{rate}×</option>}{rates.map(value => <option key={value} value={value}>{value}×</option>)}
      </select></Squircle> : <span aria-label="Video hızı" style={{ color: PLAYER_MUTED, fontSize: 12, flexShrink: 0 }}>{rate}×</span>}
      {button("Aynı ana gel", "sync", chrome.onSync, !visible || !connected || !chrome.canSync)}
      {button("İzlerken ADSE bildirimlerini gizle", "bell", () => chrome.onQuietChange(!chrome.quiet), false, false, chrome.quiet)}
    </div>
  </div>;
}
