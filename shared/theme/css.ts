// Turns a Theme into what the renderer needs: CSS variables, classes, background CSS, font loading
// and scoped custom CSS. Pure, so the builder preview and the live form look identical.

import { isDark, over, toHex } from "./contrast";
import { DEFAULT_THEME, HOSTED_FONTS, isGoogleFont, type Theme } from "./schema";

/** Where fonts and Hack Club assets load from. Configurable (NUXT_PUBLIC_FONTS_URL, NUXT_PUBLIC_HACKCLUB_ASSETS_URL). */
export type AssetSources = { fonts: string; hackclubAssets: string };
export const DEFAULT_SOURCES: AssetSources = { fonts: "https://fonts.googleapis.com", hackclubAssets: "https://assets.hackclub.com" };

/** Points URLs on the default Hack Club assets host at the configured one (presets and hosted fonts use it). */
export function rebaseAsset(url: string, sources: AssetSources = DEFAULT_SOURCES): string {
  const base = sources.hackclubAssets.replace(/\/+$/, "");
  return url && base !== DEFAULT_SOURCES.hackclubAssets && url.startsWith(`${DEFAULT_SOURCES.hackclubAssets}/`) ? base + url.slice(DEFAULT_SOURCES.hackclubAssets.length) : url;
}

const SHADOWS: Record<Theme["shape"]["cardShadow"], string> = {
  none: "none",
  sm: "0 1px 3px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.06)",
  md: "0 4px 6px -1px rgba(0,0,0,.08), 0 10px 24px -4px rgba(0,0,0,.10)",
  lg: "0 12px 32px -8px rgba(0,0,0,.18), 0 4px 10px rgba(0,0,0,.06)",
  xl: "0 28px 64px -12px rgba(0,0,0,.30)",
  hard: "6px 6px 0 0 var(--fw-text)",
  glow: "0 0 0 1px color-mix(in srgb, var(--fw-primary) 40%, transparent), 0 0 40px -4px color-mix(in srgb, var(--fw-primary) 55%, transparent)",
};

/** Themes saved before title bands existed don't have one. */
export const headerOf = (t: Theme): Theme["header"] => t.header ?? DEFAULT_THEME.header;

/** Classic OS title bars fade out to the right unless the theme says what to. */
export const barEnd = (t: Theme) => t.chrome.barColorEnd || (t.chrome.kind === "window-retro" ? toHex(over("#ffffff73", over(t.chrome.barColor, [255, 255, 255]))) : t.chrome.barColor);

const DENSITY = { compact: 0.7, comfortable: 1, spacious: 1.35 } as const;
const INPUT_SIZE = { sm: 0.85, md: 1, lg: 1.2 } as const;
/** Small fields are shorter; what people type stays readable. */
const INPUT_FONT = { sm: 0.95, md: 1, lg: 1.1 } as const;

const fontStack = (family: string, mono = false) => {
  if (family === "system-ui") return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const quoted = `'${family.replace(/'/g, "")}'`;
  return `${quoted}, ${mono || /mono|code|vt323|press start/i.test(family) ? "ui-monospace, monospace" : "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"}`;
};

/** Hex/rgb color with alpha applied, via color-mix so any valid color works. */
const alpha = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

export function themeVars(t: Theme): Record<string, string> {
  const d = DENSITY[t.layout.density];
  return {
    "--fw-primary": t.colors.primary,
    "--fw-on-primary": t.colors.onPrimary,
    "--fw-text": t.colors.text,
    "--fw-muted": t.colors.muted,
    "--fw-card": t.shape.cardOpacity >= 1 ? t.colors.card : alpha(t.colors.card, t.shape.cardOpacity),
    "--fw-card-solid": t.colors.card,
    "--fw-card-border": t.colors.cardBorder,
    "--fw-input-bg": t.colors.inputBg,
    "--fw-input-border": t.colors.inputBorder,
    "--fw-input-text": t.colors.inputText,
    "--fw-error": t.colors.error,
    "--fw-success": t.colors.success,
    "--fw-heading-font": fontStack(t.typography.headingFont),
    "--fw-body-font": fontStack(t.typography.bodyFont),
    "--fw-base-size": `${t.typography.baseSize}px`,
    "--fw-heading-scale": String(t.typography.headingScale),
    "--fw-heading-weight": String(t.typography.headingWeight),
    "--fw-heading-transform": t.typography.headingTransform,
    "--fw-letter-spacing": `${t.typography.letterSpacing}em`,
    "--fw-card-radius": `${t.shape.cardRadius}px`,
    "--fw-input-radius": `${t.shape.inputRadius}px`,
    "--fw-button-radius": `${t.shape.buttonRadius}px`,
    "--fw-border-width": `${t.shape.borderWidth}px`,
    "--fw-card-border-style": t.shape.cardBorderStyle,
    "--fw-card-shadow": SHADOWS[t.shape.cardShadow],
    "--fw-card-blur": `${t.shape.cardBlur}px`,
    "--fw-card-padding": `${t.shape.cardPadding}px`,
    "--fw-width": `${t.layout.width}px`,
    "--fw-gap": `${Math.round(28 * d)}px`,
    "--fw-density": String(d),
    "--fw-input-scale": String(INPUT_SIZE[t.inputs.size]),
    "--fw-input-font": String(INPUT_FONT[t.inputs.size]),
    "--fw-shade": `${t.shape.innerShade ?? 0}px`,
    "--fw-split-width": `${t.layout.splitWidth}%`,
    "--fw-bar-bg": t.chrome.barColor,
    "--fw-bar-end": barEnd(t),
    // The "Made with" link sits outside the card, on the background.
    "--fw-badge": ["classic", "chat", "focus", "minimal"].includes(t.layout.mode) ? (isDark(over(t.background.color, [255, 255, 255])) ? "#ffffffb0" : "#000000a0") : t.colors.muted,
    "--fw-band-bg": headerOf(t).color,
    "--fw-band-text": headerOf(t).text,
    "--fw-bar-text": t.chrome.barText,
    "--fw-cover-height": `${t.branding.coverHeight}px`,
    "--fw-logo-height": `${t.branding.logoHeight}px`,
    "--fw-anim-speed": `${t.background.animated.speed}s`,
    "--fw-anim-1": t.background.animated.colors[0] ?? t.colors.primary,
    "--fw-anim-2": t.background.animated.colors[1] ?? t.colors.primary,
    "--fw-anim-3": t.background.animated.colors[2] ?? t.background.animated.colors[0] ?? t.colors.primary,
    "--fw-anim-4": t.background.animated.colors[3] ?? t.background.animated.colors[1] ?? t.colors.primary,
  };
}

export function themeClasses(t: Theme): string[] {
  return [
    `fw-layout-${t.layout.mode}`,
    `fw-align-${t.layout.align}`,
    `fw-valign-${t.layout.verticalAlign}`,
    `fw-density-${t.layout.density}`,
    `fw-labels-${t.layout.labelPosition}`,
    `fw-split-${t.layout.splitSide}`,
    `fw-inputs-${t.inputs.style}`,
    `fw-choices-${t.inputs.choiceStyle}`,
    `fw-buttons-${t.buttons.style}`,
    `fw-buttons-align-${t.buttons.align}`,
    `fw-buttons-shadow-${t.buttons.shadow}`,
    t.buttons.uppercase ? "fw-buttons-upper" : "",
    `fw-chrome-${t.chrome.kind}`,
    headerOf(t).style === "band" ? `fw-band fw-band-${headerOf(t).texture}` : "",
    `fw-controls-${t.chrome.controls ?? "dots"}`,
    t.shape.innerShade ? "fw-shaded" : "",
    `fw-progress-${t.progress.kind}`,
    `fw-scheme-${t.colorScheme}`,
    `fw-transition-${t.layout.transition}`,
    t.layout.questionNumbers ? "fw-numbered" : "",
    t.shape.cardBlur > 0 ? "fw-glass" : "",
  ].filter(Boolean);
}

function gradientCss(g: Theme["background"]["gradient"]) {
  const stops = g.stops.map((s) => `${s.color} ${s.at}%`).join(", ");
  if (g.kind === "radial") return `radial-gradient(circle at 50% 30%, ${stops})`;
  if (g.kind === "conic") return `conic-gradient(from ${g.angle}deg at 50% 50%, ${stops})`;
  return `linear-gradient(${g.angle}deg, ${stops})`;
}

function patternCss(p: Theme["background"]["pattern"]): { image: string; size: string } {
  const c = p.color;
  const s = p.size;
  switch (p.kind) {
    case "dots":
      return { image: `radial-gradient(${c} 1.5px, transparent 1.6px)`, size: `${s}px ${s}px` };
    case "grid":
      return { image: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, size: `${s}px ${s}px` };
    case "lines":
      return { image: `linear-gradient(${c} 1px, transparent 1px)`, size: `${s}px ${s}px` };
    case "diagonal":
      return { image: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${s / 2}px)`, size: "auto" };
    case "checker":
      return { image: `conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0)`, size: `${s}px ${s}px` };
    case "cross":
      return {
        image: `linear-gradient(${c} 2px, transparent 2px), linear-gradient(90deg, ${c} 2px, transparent 2px)`,
        size: `${s}px ${s}px`,
      };
    case "waves":
      return {
        image: `radial-gradient(circle at 100% 50%, transparent 20%, ${c} 21%, ${c} 34%, transparent 35%, transparent), radial-gradient(circle at 0% 50%, transparent 20%, ${c} 21%, ${c} 34%, transparent 35%, transparent)`,
        size: `${s * 2}px ${s}px`,
      };
    case "noise":
      // A tiny SVG turbulence tile; opacity comes from the layer.
      return {
        image: `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`)}")`,
        size: "160px 160px",
      };
  }
}

/** Styles for the fixed background layer and its overlay/pattern layer. */
export function backgroundLayers(t: Theme): { base: Record<string, string>; image: Record<string, string> | null; overlay: Record<string, string> | null; animatedClass: string | null } {
  const bg = t.background;
  const base: Record<string, string> = { backgroundColor: bg.color };
  let image: Record<string, string> | null = null;
  let overlay: Record<string, string> | null = null;
  let animatedClass: string | null = null;

  if (bg.type === "gradient") base.backgroundImage = gradientCss(bg.gradient);
  if (bg.type === "image" && bg.image.url) {
    image = {
      backgroundImage: `url("${bg.image.url}")`,
      backgroundSize: bg.image.size === "repeat" ? "auto" : bg.image.size,
      backgroundRepeat: bg.image.size === "repeat" ? "repeat" : "no-repeat",
      backgroundPosition: bg.image.position,
      ...(bg.image.fixed ? { backgroundAttachment: "fixed" } : {}),
      ...(bg.image.blur ? { filter: `blur(${bg.image.blur}px)`, inset: `-${bg.image.blur * 2}px` } : {}),
    };
  }
  if (bg.type === "pattern") {
    const p = patternCss(bg.pattern);
    image = { backgroundImage: p.image, backgroundSize: p.size, opacity: String(bg.pattern.opacity) };
  }
  if (bg.type === "animated") animatedClass = `fw-anim-${bg.animated.kind}`;
  if ((bg.type === "image" || bg.type === "pattern" || bg.type === "animated" || bg.type === "gradient") && bg.overlay.opacity > 0) {
    overlay = { backgroundColor: bg.overlay.color, opacity: String(bg.overlay.opacity) };
  }
  return { base, image, overlay, animatedClass };
}

/**
 * Google Fonts stylesheets for the theme's fonts, and for uploaded ones without a bold file: many are
 * also on Google Fonts, and a real bold looks much better than one the browser fakes. One plain request per family (always valid: the
 * regular weight) plus one asking for a weight range, which Google rejects for static families
 * that lack it; a rejected stylesheet is harmless, so both are loaded.
 */
export function googleFontHrefs(t: Theme, sources: AssetSources = DEFAULT_SOURCES): string[] {
  const custom = t.typography.customFonts.filter((f) => f.weight >= 600).map((f) => f.family);
  const families = [...new Set([t.typography.headingFont, t.typography.bodyFont])].filter((f) => isGoogleFont(f, custom));
  const fam = (f: string) => encodeURIComponent(f).replace(/%20/g, "+");
  const base = sources.fonts.replace(/\/+$/, "");
  return families.flatMap((f) => [
    `${base}/css2?family=${fam(f)}&display=swap`,
    `${base}/css2?family=${fam(f)}:wght@300;400;500;600;700;800&display=swap`,
  ]);
}

/** @font-face rules for custom and hosted fonts. */
export function fontFaceCss(t: Theme, sources: AssetSources = DEFAULT_SOURCES): string {
  const faces: { family: string; url: string; weight: number; style: string }[] = [...t.typography.customFonts];
  for (const fam of new Set([t.typography.headingFont, t.typography.bodyFont])) {
    for (const f of HOSTED_FONTS[fam] ?? []) faces.push({ family: fam, url: rebaseAsset(f.url, sources), weight: f.weight, style: "normal" });
  }
  return faces
    .map((f) => {
      const fmt = /\.woff2(\?|$)/i.test(f.url) ? "woff2" : /\.woff(\?|$)/i.test(f.url) ? "woff" : /\.otf(\?|$)/i.test(f.url) ? "opentype" : "truetype";
      return `@font-face{font-family:'${f.family.replace(/'/g, "")}';src:url("${f.url}") format("${fmt}");font-weight:${f.weight};font-style:${f.style};font-display:swap}`;
    })
    .join("\n");
}

/**
 * Prefixes every selector in `css` with `scope`, so custom CSS can't restyle the page around the
 * form (the builder, for one). `html`, `body` and `:root` map to the scope itself. Handles nested
 * @media/@supports/@container; @keyframes and @font-face pass through untouched.
 */
export function scopeCss(css: string, scope: string): string {
  let out = "";
  let i = 0;
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");

  const readBlock = (start: number): [string, number] => {
    // `start` is just after "{"; returns the inner text and the index after the matching "}".
    let depth = 1;
    let j = start;
    while (j < src.length && depth > 0) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}") depth--;
      j++;
    }
    return [src.slice(start, j - 1), j];
  };

  const scopeSelector = (sel: string) =>
    sel
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        if (/^(html|body|:root)$/i.test(s)) return scope;
        const replaced = s.replace(/^(html|body|:root)\b\s*/i, "");
        if (replaced !== s) return `${scope} ${replaced}`.trim();
        if (s.startsWith(".fw-root")) return `${scope}${s.slice(".fw-root".length)}`;
        return `${scope} ${s}`;
      })
      .join(", ");

  while (i < src.length) {
    const open = src.indexOf("{", i);
    if (open === -1) break;
    const head = src.slice(i, open).trim();
    const [body, next] = readBlock(open + 1);
    if (/^@(media|supports|container|layer)\b/i.test(head)) out += `${head}{${scopeCss(body, scope)}}\n`;
    else if (/^@(-webkit-)?keyframes\b|^@font-face\b|^@property\b/i.test(head)) out += `${head}{${body}}\n`;
    else if (head.startsWith("@")) {
      /* drop other at-rules (@import is already stripped) */
    } else if (head) out += `${scopeSelector(head)}{${body}}\n`;
    i = next;
  }
  return out;
}
