// Cleans up a theme written by an AI, which never sees how it looks. Text is kept readable, and its
// CSS may decorate the form but not move, resize or cover anything. Themes people make by hand
// don't go through here.

import { contrast, colorsIn, isDark, over, parseColor, readable, worst, type Rgb } from "./contrast";
import { barEnd, themeVars } from "./css";
import type { Theme } from "./schema";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Colors that can end up behind the form. A photo could be anything from black to white. */
function backdrops(t: Theme): Rgb[] {
  const bg = t.background;
  const base = over(bg.color, [255, 255, 255]);
  const under = bg.type === "gradient" ? bg.gradient.stops.map((s) => over(s.color, base)) : bg.type === "image" && bg.image.url ? ([[0, 0, 0], [255, 255, 255]] as Rgb[]) : [base];
  return bg.type === "solid" ? under : under.map((c) => over(bg.overlay.color, c, bg.overlay.opacity));
}
const hasCard = (t: Theme) => t.layout.mode === "classic" || t.layout.mode === "split";
/** What questions are written on. */
const surfacesOf = (t: Theme) => (hasCard(t) ? backdrops(t).map((c) => over(t.colors.card, c, t.shape.cardOpacity)) : backdrops(t));

export function tidyTheme(given: Theme): Theme {
  const t = JSON.parse(JSON.stringify(given)) as Theme;
  const { colors: c, shape, layout, typography, branding, background } = t;

  layout.width = clamp(layout.width, 480, 960);
  shape.cardPadding = clamp(shape.cardPadding, 24, 64);
  typography.baseSize = clamp(typography.baseSize, 14, 20);
  typography.headingScale = clamp(typography.headingScale, 1.2, 2.8);
  typography.letterSpacing = clamp(typography.letterSpacing, -0.03, 0.08);
  branding.logoHeight = clamp(branding.logoHeight, 20, 96);
  shape.innerShade = clamp(shape.innerShade, 0, 20);
  if (background.type === "image" && !background.image.url) background.type = "solid";
  if (background.type === "image") background.image.blur = clamp(background.image.blur, 0, 20);

  // Text straight on a photo, or on a see-through card over one, needs something solid behind it.
  const dark = isDark(over(c.text, [255, 255, 255]));
  for (let i = 0; i < 20 && worst(dark ? [0, 0, 0] : [255, 255, 255], surfacesOf(t)) < 7; i++) {
    if (hasCard(t) && shape.cardOpacity < 1) shape.cardOpacity = Math.min(1, shape.cardOpacity + 0.05);
    else if (!hasCard(t) && background.type !== "solid") {
      if (isDark(over(background.overlay.color, [255, 255, 255])) === dark || background.overlay.opacity === 0) background.overlay.color = dark ? "#ffffff" : "#000000";
      background.overlay.opacity = clamp(background.overlay.opacity + 0.05, 0.3, 0.85);
    } else break;
  }

  const page = surfacesOf(t);
  c.text = readable(c.text, page, 7);
  c.muted = readable(c.muted, page, 4.5);
  c.error = readable(c.error, page, 4.5);
  c.success = readable(c.success, page, 3);
  const inputs = page.map((p) => over(c.inputBg, p));
  c.inputText = readable(c.inputText, inputs, 4.5);
  if (t.inputs.style === "outlined" || t.inputs.style === "underlined") c.inputBorder = readable(c.inputBorder, page, 1.3);
  if (t.buttons.style !== "filled" && t.buttons.style !== "gradient") c.primary = readable(c.primary, page, 4.5);
  c.onPrimary = readable(c.onPrimary, page.map((p) => over(c.primary, p)), 3.5);
  const bar = [t.chrome.barColor, barEnd(t)].map((x) => over(x, page[0]!));
  t.chrome.barText = readable(t.chrome.barText, bar, 4.5);
  t.header.text = readable(t.header.text, [over(t.header.color, page[0]!)], 4.5);
  t.colorScheme = isDark(page[0]!) ? "dark" : "light";
  t.customCss = tidyCss(t.customCss, t);
  return t;
}

// ---------- CSS ----------

const DECORATION = /^(background(-(color|image|size|position|repeat|blend-mode))?|border(-(top|right|bottom|left))?(-(color|style|width))?|border-(top|bottom)-(left|right)-radius|border-radius|outline(-(color|style|width|offset))?|box-shadow|color|filter|font-(style|weight)|text-decoration(-.+)?|text-shadow|text-transform|transition(-.+)?|accent-color|caret-color)$/;
/** Text sits on these, so their backgrounds have to suit it. */
const SURFACES = "card|input|choice|btn|btn-primary|btn-secondary|chrome-bar|bubble|bubble-q|bubble-a";
/** These are text. They get no box of their own: the theme's `header` does that properly. */
const TEXT = "header|title|description|page-title|page-desc|welcome-title|ending-title|label|help|error|chrome-title|heading";
const TARGET = new RegExp(`^\\.fw-(${SURFACES}|${TEXT}|bg|progress-track|progress-fill|chrome-buttons|cover|logo|divider|section|popup)(?![\\w-])[^,]*$`);
const STATE = /:(hover|focus|focus-visible|focus-within|active)\b/;

/** Splits on `;`, but not inside url() or quotes. */
const declarations = (body: string) =>
  (body.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\((?:[^()"']|"[^"]*"|'[^']*'|\([^()]*\))*\))+/g) ?? []).flatMap((d) => {
    const at = d.indexOf(":");
    return at > 0 ? [[d.slice(0, at).trim().toLowerCase(), d.slice(at + 1).trim()] as [string, string]] : [];
  });
const shadows = (value: string) => value.split(/,(?![^(]*\))/).map((s) => s.trim());
const lengths = (value: string) => (value.replace(/#[0-9a-f]+|\([^)]*\)/gi, "").match(/-?\d*\.?\d+(?=px|em|rem|\s|$)/g) ?? []).map(Number);

export function tidyCss(css: string, t: Theme): string {
  const vars = themeVars(t);
  const resolve = (v: string) => v.replace(/var\((--fw-[\w-]+)[^)]*\)/g, (_, name: string) => vars[name] ?? "");
  const page = surfacesOf(t)[0]!;
  const inkOf = (selector: string) => (selector.includes("-input") ? t.colors.inputText : selector.includes("-chrome-bar") ? t.chrome.barText : t.colors.text);

  const rule = (selector: string, body: string): string => {
    const targets = selector.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\.fw-progress(?![\w-])/, ".fw-progress-track")).filter((s) => TARGET.test(s) && !/::?(before|after)/.test(s));
    if (!targets.length) return "";
    const isText = targets.some((s) => new RegExp(`\\.fw-(${TEXT})(?![\\w-])`).test(s));
    const isButton = targets.every((s) => s.includes(".fw-btn"));
    const isSurface = targets.some((s) => new RegExp(`\\.fw-(${SURFACES})(?![\\w-])`).test(s));
    let kept = declarations(body).filter(([prop, value]) => {
      if (!DECORATION.test(prop) || /url\(\)/.test(value)) return false;
      if (isText && /^(background|border|outline|box-shadow|filter)/.test(prop)) return false;
      if (/^border/.test(prop) && Math.max(0, ...lengths(value)) > (/radius/.test(prop) ? 60 : 6)) return false;
      // Glowing text suits dark themes. A shadow behind dark text only smudges it.
      if (prop === "text-shadow") return isDark(page);
      // Focus rings are how people using a keyboard know where they are.
      if (/^outline/.test(prop) && /^(none|0)/.test(value)) return false;
      if (prop === "filter") return STATE.test(selector) && /^(brightness|saturate|contrast)\([\d.]+%?\)$/.test(value);
      return true;
    });
    // Border widths are a setting. Changed on some controls and not others, they stop lining up.
    if (targets.some((s) => /\.fw-(input|choice|btn)/.test(s)))
      kept = kept.flatMap(([prop, value]): [string, string][] => {
        if (!/^border(-width|-style|-(top|right|bottom|left).*)?$/.test(prop)) return [[prop, value]];
        const ink = value.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i)?.[0];
        return prop === "border" && ink ? [["border-color", ink]] : [];
      });
    // Shading inside the card disappears wherever something in it has a background.
    if (targets.some((s) => s.includes(".fw-card")))
      kept = kept.flatMap(([prop, value]): [string, string][] => {
        if (prop !== "box-shadow") return [[prop, value]];
        const outer = shadows(value).filter((s) => !(/\binset\b/.test(s) && (lengths(s)[2] ?? 0) > 2));
        return outer.length ? [[prop, outer.join(", ")]] : [];
      });

    const isBackground = ([prop]: [string, string]) => /^background(-color|-image)?$/.test(prop);
    const painted = kept.filter(isBackground).flatMap(([, v]) => colorsIn(resolve(v)).filter((x) => x[3] > 0).map((x) => over(x, page)));
    const own = kept.findLast(([prop]) => prop === "color")?.[1];
    const ownColor = own ? resolve(own) : null;
    const drop = (test: (d: [string, string]) => boolean) => (kept = kept.filter((d) => !test(d)));
    if (isSurface && kept.some(isBackground)) {
      if (isButton && painted.length) {
        // A repainted button may need different text.
        const ink = ownColor && parseColor(ownColor) ? ownColor : selector.includes("btn-primary") ? t.colors.onPrimary : t.colors.text;
        drop(([prop]) => prop === "color");
        const fixed = readable(ink, painted, 4.5);
        if (worst(fixed, painted) >= 3) kept.push(["color", fixed]);
        else drop(isBackground);
      } else {
        const ink = ownColor && parseColor(ownColor) ? ownColor : inkOf(selector);
        if (!painted.length || worst(ink, painted) < 4.5) drop((d) => isBackground(d) || d[0] === "color");
      }
    } else if (own && !isButton) {
      const parsed = ownColor ? parseColor(ownColor) : null;
      const behind = targets.some((s) => s.includes("-chrome")) ? over(t.chrome.barColor, page) : page;
      const onBand = t.header.style === "band" && targets.some((s) => /-(header|title|description)/.test(s) && !/-(page|welcome|ending|chrome)-/.test(s));
      if (!parsed || onBand || contrast(over(parsed, behind), behind) < 4) drop(([prop]) => prop === "color");
    }
    return kept.length ? `${targets.join(", ")} {\n${kept.map(([p, v]) => `  ${p}: ${v};`).join("\n")}\n}\n` : "";
  };

  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  for (let i = 0; i < src.length; ) {
    const open = src.indexOf("{", i);
    if (open < 0) break;
    let depth = 1;
    let end = open + 1;
    for (; end < src.length && depth; end++) depth += src[end] === "{" ? 1 : src[end] === "}" ? -1 : 0;
    const head = src.slice(i, open).trim();
    const body = src.slice(open + 1, end - 1);
    if (/^@(media|supports)\b/i.test(head)) {
      const inner = tidyCss(body, t);
      if (inner) out += `${head} {\n${inner}}\n`;
    } else if (!head.startsWith("@")) out += rule(head, body);
    i = end;
  }
  return out.trim();
}
