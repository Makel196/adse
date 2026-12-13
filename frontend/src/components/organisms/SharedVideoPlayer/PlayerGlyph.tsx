import glyphs from "../../../../../shared/player-glyphs.json";

export type PlayerGlyphName = keyof typeof glyphs.glyphs;

/** The exact same paths generate Android's player_* VectorDrawable resources. */
export function PlayerGlyph({ name }: { name: PlayerGlyphName }) {
  return <svg width={glyphs.renderSize} height={glyphs.renderSize} viewBox={`0 0 ${glyphs.viewportSize} ${glyphs.viewportSize}`}
    fill="none" stroke="currentColor" strokeWidth={glyphs.strokeWidth} strokeLinecap={glyphs.strokeLinecap as "round"} strokeLinejoin={glyphs.strokeLinejoin as "round"} aria-hidden="true" focusable="false">
    {glyphs.glyphs[name].map((path, index) => <path key={index} d={path.d} fill={path.fill ? "currentColor" : "none"} stroke={path.fill ? "none" : "currentColor"} />)}
  </svg>;
}
