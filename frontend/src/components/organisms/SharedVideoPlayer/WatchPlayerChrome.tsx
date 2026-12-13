import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import type { SharedPlayerChrome } from "./SharedVideoPlayer.types";
import { PLAYER_ROSE, PLAYER_TEXT, playerChromeStyles as styles } from "./WatchPlayerChrome.styles";

export interface WatchPlayerChromeProps {
  chrome: SharedPlayerChrome;
  canControl?: boolean;
  connected?: boolean;
  fullscreen?: boolean;
  onFullscreen?: () => void;
  visible?: boolean;
  overlay?: boolean;
  onMenuOpenChange?: (open: boolean) => void;
  castLabel?: string;
}

const bounded = (value: number, max: number) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
function clock(value: number) {
  const seconds = Math.floor(bounded(value, 7 * 86400));
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ""}${String(Math.floor(seconds / 60) % 60).padStart(hours ? 2 : 1, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
type Glyph = "play" | "pause" | "back" | "forward" | "volume" | "sync" | "cast" | "expand" | "collapse" | "bell" | "check" | "close";
function Glyph({ name }: { name: Glyph }) {
  const paths: Partial<Record<Glyph, ReactNode>> = {
    play: <path d="M7.5 5.7c0-1.4 1.5-2.3 2.7-1.5l9.1 6.3c1 .7 1 2.3 0 3l-9.1 6.3c-1.2.8-2.7-.1-2.7-1.5Z" fill="currentColor" stroke="none" />,
    pause: <><rect x="5.5" y="4.5" width="4.8" height="15" rx="2.4" fill="currentColor" stroke="none" /><rect x="13.7" y="4.5" width="4.8" height="15" rx="2.4" fill="currentColor" stroke="none" /></>,
    volume: <><path d="M10.5 5.1c0-.9-1-1.4-1.7-.9L5 7H3.8C2.8 7 2 7.8 2 8.8v6.4c0 1 .8 1.8 1.8 1.8H5l3.8 2.8c.7.5 1.7 0 1.7-.9Z" /><path d="M14.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13" /></>,
    sync: <><path d="M20 10a8 8 0 0 0-13.7-4.7L3.5 8M3.5 3.5v2.8A1.7 1.7 0 0 0 5.2 8H8M4 14a8 8 0 0 0 13.7 4.7l2.8-2.7m0 4.5v-2.8a1.7 1.7 0 0 0-1.7-1.7H16" /></>,
    cast: <><path d="M3.5 8V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H16M3 12a9 9 0 0 1 9 9M3 16.5A4.5 4.5 0 0 1 7.5 21" /><circle cx="3" cy="21" r="1.4" fill="currentColor" stroke="none" /></>,
    expand: <path d="M8 3.5H5.5a2 2 0 0 0-2 2V8M16 3.5h2.5a2 2 0 0 1 2 2V8M3.5 16v2.5a2 2 0 0 0 2 2H8m8 0h2.5a2 2 0 0 0 2-2V16" />,
    collapse: <path d="M3.5 8H6a2 2 0 0 0 2-2V3.5m8 0V6a2 2 0 0 0 2 2h2.5M8 20.5V18a2 2 0 0 0-2-2H3.5m17 0H18a2 2 0 0 0-2 2v2.5" />,
    bell: <><path d="M17.5 8a5.5 5.5 0 0 0-11 0c0 4.5-.9 5.7-1.9 7.1-.6.8-.1 1.9 1 1.9h12.8c1.1 0 1.6-1.1 1-1.9-1-1.4-1.9-2.6-1.9-7.1M10 20.5a2.5 2.5 0 0 0 4 0" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {name === "back" || name === "forward" ? <><path d={name === "back" ? "M4 8a9 9 0 1 1-1 8M4 3.5v2.8A1.7 1.7 0 0 0 5.7 8H8.5" : "M20 8a9 9 0 1 0 1 8m-1-12.5v2.8A1.7 1.7 0 0 1 18.3 8h-2.8"} /><text x="12" y="16" textAnchor="middle" fontSize="9" fontWeight="800" fill="currentColor" stroke="none">10</text></> : paths[name]}
  </svg>;
}

export function WatchPlayerChrome({ chrome, canControl = true, connected = true, fullscreen = false, onFullscreen, visible = true, overlay = false, onMenuOpenChange, castLabel = "TV’ye ekranı yansıt" }: WatchPlayerChromeProps) {
  const [menu, setMenu] = useState<"speed" | "volume" | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const menuRoot = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const menuChanged = useRef(onMenuOpenChange); menuChanged.current = onMenuOpenChange;
  const menuId = `player-menu-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = bounded(chrome.duration, 7 * 86400);
  const cursor = bounded(chrome.position, total);
  const volume = bounded(chrome.volume, 100);
  const rate = Number.isFinite(chrome.rate) ? Math.max(0.25, Math.min(2, chrome.rate)) : 1;
  const rates = [0.75, 1, 1.25, 1.5, 2];
  const controlReady = visible && chrome.ready && connected;
  const transportReady = controlReady && canControl && !chrome.localPlaybackRequired;
  const activeMenu = visible && (menu !== "speed" || transportReady) ? menu : null;
  function closeMenu(restoreFocus = true) {
    setMenu(null);
    if (restoreFocus && visible) trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    menuChanged.current?.(activeMenu !== null);
    return () => menuChanged.current?.(false);
  }, [activeMenu]);
  useEffect(() => { if (!visible || menu === "speed" && !transportReady) setMenu(null); }, [visible, transportReady, menu]);
  useEffect(() => {
    if (!activeMenu) return;
    const node = menuRoot.current;
    const document = node?.ownerDocument;
    if (!node || !document) return;
    (node.querySelector<HTMLElement>(activeMenu === "speed" ? '[role="menuitemradio"][aria-checked="true"]' : 'input[type="range"]') ??
      node.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus({ preventScroll: true });
    if (!overlay) node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const outside = (event: PointerEvent) => {
      if (!node.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) closeMenu(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); closeMenu(); return; }
      if (event.key === "Tab") { closeMenu(); return; }
      if (activeMenu !== "speed" || !["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const items = [...node.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
        (index + (event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1) + items.length) % items.length;
      items[next]?.focus({ preventScroll: true });
    };
    const view = document.defaultView;
    const blurred = () => closeMenu(false);
    document.addEventListener("pointerdown", outside, true);
    view?.addEventListener("keydown", key, true);
    view?.addEventListener("blur", blurred);
    return () => { document.removeEventListener("pointerdown", outside, true); view?.removeEventListener("keydown", key, true); view?.removeEventListener("blur", blurred); };
  }, [activeMenu, overlay]);
  const button = (label: string, glyph: Glyph, onClick: () => void, disabled = false, primary = false, pressed?: boolean) => <Squircle
    as="button" radius={12} background={primary ? PLAYER_ROSE : "rgba(255,255,255,0.09)"} aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled || !visible} onClick={onClick} style={{ ...styles.button, ...(primary ? styles.primary : {}), ...(pressed ? { color: PLAYER_ROSE } : {}), opacity: disabled ? 0.4 : 1 }}>
    <Glyph name={glyph} />
  </Squircle>;
  const brand = <span style={{ fontFamily: "Manrope, sans-serif", fontSize: 16, fontWeight: 800, letterSpacing: 0, color: PLAYER_TEXT }}>adse<span className="brand-dot">.</span></span>;
  const localActions = <div style={styles.row}>{button(castLabel, "cast", chrome.onCast)}
    {onFullscreen && button(fullscreen ? "Tam ekrandan çık" : "Bu telefonda tam ekran", fullscreen ? "collapse" : "expand", onFullscreen)}</div>;
  const transport = chrome.localPlaybackRequired ? <Squircle as="button" radius={12} background={PLAYER_ROSE} aria-label="Bu telefonda izlemeyi etkinleştir" disabled={!visible || !connected} onClick={chrome.onEnableLocalPlayback}
      style={{ minHeight: 44, padding: "10px 12px", color: "#301620", fontSize: 12, fontWeight: 800 }}>Bu telefonda izlemeyi etkinleştir</Squircle>
      : canControl ? <div style={{ ...styles.transport, ...(overlay ? { margin: "auto 0" } : {}) }} data-player-transport>
        {button("10 saniye geri", "back", () => chrome.onSeek(bounded(cursor - 10, total)), !transportReady || !total)}
        {button(chrome.playing ? "Duraklat" : "Birlikte başlat", chrome.playing ? "pause" : "play", chrome.onTogglePlayback, !transportReady, true)}
        {button("10 saniye ileri", "forward", () => chrome.onSeek(bounded(cursor + 10, total)), !transportReady || !total)}
      </div> : <p style={{ ...styles.caption, ...styles.transport, textAlign: "center" }}>Oynatmayı odanın yöneticisi kontrol ediyor.</p>;
  const menuButton = (kind: "speed" | "volume", label: string, content: ReactNode, caption: string, disabled = false) => <Squircle as="button" radius={12}
    background={activeMenu === kind ? "#352637" : "rgba(255,255,255,0.05)"} aria-label={label} aria-haspopup={kind === "speed" ? "menu" : "dialog"}
    aria-expanded={activeMenu === kind} aria-controls={activeMenu === kind ? menuId : undefined} disabled={!visible || disabled}
    onClick={event => { trigger.current = event.currentTarget; setMenu(previous => previous === kind ? null : kind); }}
    onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); event.stopPropagation(); trigger.current = event.currentTarget; setMenu(kind); } }} style={{ ...styles.secondaryButton, opacity: disabled ? 0.4 : 1 }}>
    {content}<span>{caption}</span>
  </Squircle>;
  const secondaryButton = (label: string, glyph: Glyph, caption: string, onClick: () => void, disabled = false, pressed?: boolean) => <Squircle as="button" radius={12}
    background="rgba(255,255,255,0.05)" aria-label={label} aria-pressed={pressed} disabled={!visible || disabled} onClick={onClick}
    style={{ ...styles.secondaryButton, ...(pressed ? { color: PLAYER_ROSE } : {}), opacity: disabled ? 0.4 : 1 }}><Glyph name={glyph} /><span>{caption}</span></Squircle>;
  return <div ref={root} data-watch-player-chrome data-player-overlay={overlay || undefined} role="group" aria-label="ADSE oynatıcı kontrolleri"
    aria-hidden={!visible} inert={!visible} style={{ ...styles.panel, ...(overlay ? styles.overlay : {}), opacity: visible ? 1 : 0, visibility: visible ? "visible" : "hidden", pointerEvents: visible ? "auto" : "none", transition: "opacity 180ms ease" }}>
    <div data-player-zone="top" style={{ ...styles.row, justifyContent: "space-between", ...(overlay ? { marginBottom: "auto" } : {}) }}>{brand}{localActions}</div>
    {transport}
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={styles.clock}><span>{clock(cursor)}</span><span>{clock(total)}</span></div>
      <input type="range" min={0} max={Math.max(1, total)} step={1} value={cursor} aria-label="Video zamanı" aria-valuetext={`${clock(cursor)} / ${clock(total)}`}
        disabled={!transportReady || !total} onChange={event => chrome.onSeek(bounded(Number(event.currentTarget.value), total))} style={styles.range} />
    </div>
    <div data-player-zone="secondary" style={styles.secondary}>
      {menuButton("volume", "Video sesi", <Glyph name="volume" />, "Ses")}
      {canControl ? menuButton("speed", "Video hızı", <span style={{ fontSize: 16, lineHeight: "22px", fontWeight: 800 }}>{rate}×</span>, "Hız", !transportReady)
        : <span aria-label="Video hızı" style={styles.secondaryButton}><span style={{ fontSize: 16, lineHeight: "22px", fontWeight: 800 }}>{rate}×</span><span>Hız · yönetici</span></span>}
      {secondaryButton("Aynı ana gel", "sync", "Eşitle", chrome.onSync, !connected || !chrome.canSync)}
      {secondaryButton("İzlerken ADSE bildirimlerini gizle", "bell", chrome.quiet ? "Gizli" : "Bildirim", () => chrome.onQuietChange(!chrome.quiet), false, chrome.quiet)}
    </div>
    {activeMenu && <div ref={menuRoot} id={menuId} data-player-menu={activeMenu} role={activeMenu === "volume" ? "dialog" : undefined} aria-label={activeMenu === "volume" ? "Video sesi" : undefined} style={overlay ? styles.menuOverlay : { width: "100%", minWidth: 0 }}>
      <Squircle radius={12} background="#27202e" style={styles.menu}>
        <div style={{ ...styles.row, justifyContent: "space-between", marginBottom: 6 }}><strong style={{ fontSize: 12 }}>{activeMenu === "speed" ? "Oynatma hızı" : `Video sesi · ${Math.round(volume)}%`}</strong>
          {button("Oynatıcı menüsünü kapat", "close", () => closeMenu())}</div>
        {activeMenu === "speed" ? <div role="menu" aria-label="Oynatma hızı" style={styles.menuChoices}>
          {rates.map(value => <Squircle key={value} as="button" radius={12} role="menuitemradio" aria-label={`${value}×`} aria-checked={rate === value} tabIndex={rate === value ? 0 : -1}
            background={rate === value ? "#f6a0bc" : "#382e40"} onClick={() => { if (transportReady) { chrome.onRateChange(value); closeMenu(); } }}
            style={{ minHeight: 44, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, color: rate === value ? "#301620" : "#fff5f8", fontSize: 13, fontWeight: 800 }}>
            {rate === value && <Glyph name="check" />}<span>{value}×</span>
          </Squircle>)}
        </div> : <input type="range" min={0} max={100} step={1} value={volume} aria-label="Video ses seviyesi" aria-valuetext={`${Math.round(volume)}%`}
          onChange={event => chrome.onVolumeChange(bounded(Number(event.currentTarget.value), 100))} style={styles.range} />}
      </Squircle>
    </div>}
  </div>;
}
