import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Squircle } from "@/components/atoms/Squircle";
import type { SharedPlayerChrome } from "./SharedVideoPlayer.types";
import { PLAYER_ROSE, PLAYER_TEXT, playerChromeStyles as styles } from "./WatchPlayerChrome.styles";
import { PlayerGlyph as Glyph, type PlayerGlyphName } from "./PlayerGlyph";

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
function playerRange(label: string, valueText: string, value: number, max: number, onChange: (next: number) => void, disabled = false) {
  return <div className="squircle-range-control" style={{ margin: 0, opacity: disabled ? 0.65 : 1, "--primary": PLAYER_ROSE } as React.CSSProperties}>
    <Squircle radius={3} className="squircle-range-track" background="rgba(255,255,255,.22)" aria-hidden="true" />
    <Squircle radius={3} className="squircle-range-track" background={PLAYER_ROSE} aria-hidden="true" style={{ width: `${max ? 100 * value / max : 0}%` }} />
    <input className="squircle-range" type="range" min={0} max={Math.max(1, max)} step={1} value={value} aria-label={label} aria-valuetext={valueText}
      disabled={disabled} onChange={event => onChange(bounded(Number(event.currentTarget.value), max))} style={styles.range} />
  </div>;
}

function clock(value: number) {
  const seconds = Math.floor(bounded(value, 7 * 86400));
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ""}${String(Math.floor(seconds / 60) % 60).padStart(hours ? 2 : 1, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
export function WatchPlayerChrome({ chrome, canControl = true, connected = true, fullscreen = false, onFullscreen, visible = true, overlay = false, onMenuOpenChange, castLabel = "Filmi TV’ye gönder" }: WatchPlayerChromeProps) {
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
  const button = (label: string, glyph: PlayerGlyphName, onClick: () => void, disabled = false, primary = false, pressed?: boolean) => <Squircle
    as="button" radius={12} background={primary ? PLAYER_ROSE : "rgba(255,255,255,0.09)"} aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled || !visible} onClick={onClick} style={{ ...styles.button, ...(primary ? styles.primary : {}), ...(pressed ? { color: PLAYER_ROSE } : {}), opacity: disabled ? 0.4 : 1 }}>
    <Glyph name={glyph} />
  </Squircle>;
  const brand = <span style={{ fontFamily: "Manrope, sans-serif", fontSize: fullscreen ? 20 : 17, fontWeight: 800, letterSpacing: "-.4px", color: PLAYER_TEXT }}>adse<span className="brand-dot">.</span></span>;
  const localActions = <div style={styles.row}>{chrome.onCast && button(castLabel, "cast", chrome.onCast, !controlReady)}
    {onFullscreen && button(fullscreen ? "Tam ekrandan çık" : "Bu telefonda tam ekran", fullscreen ? "collapse" : "expand", onFullscreen)}</div>;
  const transport = chrome.localPlaybackRequired ? <Squircle as="button" radius={12} background={PLAYER_ROSE} aria-label="Bu telefonda izlemeyi etkinleştir" disabled={!visible || !connected} onClick={chrome.onEnableLocalPlayback}
      style={{ minHeight: 44, padding: "10px 12px", color: "#301620", fontSize: 12, fontWeight: 800 }}>Bu telefonda izlemeyi etkinleştir</Squircle>
      : canControl ? <div style={{ ...styles.transport, ...(overlay ? { margin: "auto 0" } : {}) }} data-player-transport>
        {button("10 saniye geri", "back", () => chrome.onSeek(bounded(cursor - 10, total)), !transportReady || !total)}
        {button(chrome.playing ? "Duraklat" : "Birlikte başlat", chrome.playing ? "pause" : "play", chrome.onTogglePlayback, !transportReady, true)}
        {button("10 saniye ileri", "forward", () => chrome.onSeek(bounded(cursor + 10, total)), !transportReady || !total)}
      </div> : overlay ? null : <p style={{ ...styles.caption, textAlign: "center" }}>Oynatmayı odanın yöneticisi kontrol ediyor.</p>;
  const menuButton = (kind: "speed" | "volume", label: string, content: ReactNode, caption: string, disabled = false) => <Squircle as="button" radius={12}
    background={activeMenu === kind ? "#352637" : "rgba(255,255,255,0.05)"} aria-label={label} aria-haspopup={kind === "speed" ? "menu" : "dialog"}
    aria-expanded={activeMenu === kind} aria-controls={activeMenu === kind ? menuId : undefined} disabled={!visible || disabled}
    onClick={event => { trigger.current = event.currentTarget; setMenu(previous => previous === kind ? null : kind); }}
    onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); event.stopPropagation(); trigger.current = event.currentTarget; setMenu(kind); } }} style={{ ...styles.secondaryButton, opacity: disabled ? 0.4 : 1 }}>
    {content}<span>{caption}</span>
  </Squircle>;
  const secondaryButton = (label: string, glyph: PlayerGlyphName, caption: string, onClick: () => void, disabled = false, pressed?: boolean) => <Squircle as="button" radius={12}
    background="rgba(255,255,255,0.05)" aria-label={label} aria-pressed={pressed} disabled={!visible || disabled} onClick={onClick}
    style={{ ...styles.secondaryButton, ...(pressed ? { color: PLAYER_ROSE } : {}), opacity: disabled ? 0.4 : 1 }}><Glyph name={glyph} /><span>{caption}</span></Squircle>;
  return <div ref={root} data-watch-player-chrome data-player-overlay={overlay || undefined} role="group" aria-label="ADSE oynatıcı kontrolleri"
    aria-hidden={!visible} inert={!visible} style={{ ...styles.panel, ...(overlay ? styles.overlay : {}), opacity: visible ? 1 : 0, visibility: visible ? "visible" : "hidden", pointerEvents: visible ? "auto" : "none", transition: "opacity 180ms ease" }}>
    <div data-player-zone="top" style={{ ...styles.row, justifyContent: "space-between", ...(overlay ? { marginBottom: "auto" } : {}) }}>{brand}{localActions}</div>
    {transport}
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={styles.clock}><span>{clock(cursor)}</span><span>{clock(total)}</span></div>
      {playerRange("Video zamanı", `${clock(cursor)} / ${clock(total)}`, cursor, total, chrome.onSeek, !transportReady || !total)}
    </div>
    <div data-player-zone="secondary" style={styles.secondary}>
      {menuButton("volume", "Video sesi", <Glyph name="volume" />, "Ses")}
      {canControl ? menuButton("speed", "Video hızı", <span style={{ fontSize: 16, lineHeight: "22px", fontWeight: 800 }}>{rate}×</span>, "Hız", !transportReady)
        : <span aria-label="Video hızı" title="Hızı yönetici değiştirir" style={styles.secondaryButton}><span style={{ fontSize: 16, lineHeight: "22px", fontWeight: 800 }}>{rate}×</span><span>Hız</span></span>}
      {secondaryButton("Aynı ana gel", "sync", "Eşitle", chrome.onSync, !connected || !chrome.canSync)}
      {secondaryButton("İzlerken ADSE bildirimlerini gizle", "bell", chrome.quiet ? "Gizli" : "Bildirim", () => chrome.onQuietChange(!chrome.quiet), false, chrome.quiet)}
    </div>
    {activeMenu && <div ref={menuRoot} id={menuId} data-player-menu={activeMenu} role={activeMenu === "volume" ? "dialog" : undefined} aria-label={activeMenu === "volume" ? "Video sesi" : undefined} style={overlay ? styles.menuOverlay : { width: "100%", minWidth: 0 }}>
      <Squircle radius={12} background="#27202e" style={styles.menu}>
        <div style={{ ...styles.row, justifyContent: "space-between", marginBottom: 6 }}><strong style={{ fontSize: 12 }}>{activeMenu === "speed" ? "Oynatma hızı" : `Video sesi · ${Math.round(volume)}%`}</strong>
          {button("Oynatıcı menüsünü kapat", "close", () => closeMenu())}</div>
        {activeMenu === "speed" ? <div role="menu" aria-label="Oynatma hızı" style={styles.menuChoices}>
          {rates.map((value, index) => <Squircle key={value} as="button" radius={12} role="menuitemradio" aria-label={`${value}×`} aria-checked={rate === value} tabIndex={rate === value ? 0 : -1}
            background={rate === value ? "#f6a0bc" : "#382e40"} onClick={() => { if (transportReady) { chrome.onRateChange(value); closeMenu(); } }}
            style={{ gridColumn: index < 3 ? "span 2" : "span 3", minHeight: 44, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 5, color: rate === value ? "#301620" : "#fff5f8", fontSize: 13, fontWeight: 800 }}>
            <span>{value}×</span>
          </Squircle>)}
        </div> : playerRange("Video ses seviyesi", `${Math.round(volume)}%`, volume, 100, chrome.onVolumeChange)}
      </Squircle>
    </div>}
  </div>;
}
