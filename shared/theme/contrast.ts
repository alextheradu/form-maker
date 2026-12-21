// Reading and comparing colors, for keeping text readable.

export type Rgb = [number, number, number];
type Rgba = [number, number, number, number];
const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

export function parseColor(value: string): Rgba | null {
  const v = value.trim().toLowerCase();
  if (v === "white") return [255, 255, 255, 1];
  if (v === "black") return [0, 0, 0, 1];
  if (v === "transparent") return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{3,8})$/.exec(v)?.[1];
  if (hex && hex.length !== 5 && hex.length !== 7) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
    const at = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return [at(0), at(2), at(4), full.length === 8 ? at(6) / 255 : 1];
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/.exec(v);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1)] : null;
}

/** Every color written in a CSS value. */
export const colorsIn = (css: string): Rgba[] =>
  (css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/gi) ?? []).map(parseColor).filter((c) => c !== null);

/** `top` painted over `under`, with its own transparency and an extra `opacity`. */
export const over = (top: string | Rgba, under: Rgb, opacity = 1): Rgb => {
  const c = typeof top === "string" ? (parseColor(top) ?? [0, 0, 0, 0]) : top;
  const a = c[3] * opacity;
  return [0, 1, 2].map((i) => c[i]! * a + under[i]! * (1 - a)) as Rgb;
};

const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** The weakest contrast of `ink` across everything it sits on. */
export const worst = (ink: string | Rgb, surfaces: Rgb[]) => Math.min(...surfaces.map((s) => contrast(typeof ink === "string" ? over(ink, s) : ink, s)));
export const isDark = (c: Rgb) => luminance(c) < 0.18;

export const toHex = (c: Rgb) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

/** `ink` if it reads well on every surface, or the nearest shade of it that does. */
export function readable(ink: string, surfaces: Rgb[], min: number): string {
  if (worst(ink, surfaces) >= min) return ink;
  const target = worst(WHITE, surfaces) >= worst(BLACK, surfaces) ? WHITE : BLACK;
  const from = over(ink, surfaces[0]!);
  for (let step = 1; step < 10; step++) {
    const mixed = from.map((n, i) => n + ((target[i]! - n) * step) / 10) as Rgb;
    if (worst(mixed, surfaces) >= min) return toHex(mixed);
  }
  return toHex(target);
}
