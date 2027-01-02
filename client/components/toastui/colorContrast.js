// Display-time readability helpers for spreadsheet text colours.
//
// A text colour is stored exactly as the user picked it. These helpers only
// decide what to *draw*: when a colour that was chosen on its own (with no
// matching background) cannot be read against the current theme, a nearby
// colour of the same hue that can be read is shown instead.

/** Ratio below which a lone text colour is considered unreadable. */
export const UNREADABLE_BELOW = 3;
/** Contrast an adjusted colour is brought up to (WCAG AA for normal text). */
export const TARGET_CONTRAST = 4.5;

function channel(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of [r, g, b] (0–255). */
export function luminance([r, g, b]) {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio (1–21) between two [r, g, b] colours. */
export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** "12 34 56" → [12, 34, 56]; anything else → null. */
export function parseTriplet(s) {
  if (typeof s !== "string") return null;
  const m = /^\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*$/.exec(s);
  if (!m) return null;
  const rgb = [Number(m[1]), Number(m[2]), Number(m[3])];
  return rgb.every((n) => n <= 255) ? rgb : null;
}

/** Layer `fg` at `alpha` over `bg` (both [r, g, b]). */
export function blend(fg, bg, alpha) {
  return fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
}

function toCss([r, g, b]) {
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * The colour to draw for a lone text colour `textRgb` on background `bgRgb`.
 * Returns null when it is readable as it is. Otherwise the colour is moved
 * towards white (dark backgrounds) or black (light backgrounds) in small
 * steps, so its hue is kept as far as possible.
 */
export function readableTextColor(textRgb, bgRgb) {
  if (!textRgb || !bgRgb) return null;
  if (contrastRatio(textRgb, bgRgb) >= UNREADABLE_BELOW) return null;
  const extreme = luminance(bgRgb) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  for (let t = 0.05; t < 1; t += 0.05) {
    const c = blend(extreme, textRgb, t);
    if (contrastRatio(c, bgRgb) >= TARGET_CONTRAST) return toCss(c);
  }
  return toCss(extreme);
}

/**
 * Text colour for a header that has a background of its own but no text
 * colour: the theme text colour when that reads on it, otherwise black or
 * white, whichever is clearer. Returns null to keep the theme text colour.
 */
export function textColorForBackground(bgRgb, themeTextRgb) {
  if (!bgRgb || !themeTextRgb) return null;
  if (contrastRatio(themeTextRgb, bgRgb) >= TARGET_CONTRAST) return null;
  const dark = [15, 23, 42];
  const light = [255, 255, 255];
  return contrastRatio(dark, bgRgb) >= contrastRatio(light, bgRgb) ? toCss(dark) : toCss(light);
}

/** "#rgb" / "#rrggbb" (an alpha part is ignored) → [r, g, b]; anything else → null. */
export function parseHexColor(s) {
  if (typeof s !== "string") return null;
  const m = /^\s*#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\s*$/i.exec(s);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.replace(/./g, "$&$&");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/**
 * Text colour for a solid highlight background: black or white,
 * whichever reads better on it, so highlighted text is legible in every
 * theme (the theme text colour is light in dark themes and would vanish on
 * the usual pastel highlights). Returns null when the background is not a
 * hex colour; the caller then keeps the inherited text colour.
 */
export function highlightTextColor(background) {
  const bg = parseHexColor(background);
  if (!bg) return null;
  // Pure black, not a softer near-black: with it the better of the two always
  // reaches 4.5:1, even on mid-tone backgrounds where a softer dark would not.
  const dark = [0, 0, 0];
  const light = [255, 255, 255];
  return contrastRatio(dark, bg) >= contrastRatio(light, bg) ? toCss(dark) : toCss(light);
}
