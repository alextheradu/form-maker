// Form themes: everything about how a form looks. A theme is plain JSON so it can be saved, shared,
// versioned with the form and written by the AI designer. `sanitizeTheme` is the single gate: it
// clamps every value, so a theme from anywhere (builder, AI, import) is safe to render.

export const LAYOUT_MODES = ["classic", "focus", "split", "minimal", "chat"] as const;
export type LayoutMode = (typeof LAYOUT_MODES)[number];

export type GradientStop = { color: string; at: number };

export type Theme = {
  name: string;
  colorScheme: "light" | "dark";
  layout: {
    /** classic: a card on a background. focus: one question at a time. split: content beside an image. minimal: no card. chat: questions as messages. */
    mode: LayoutMode;
    /** Content width in px. */
    width: number;
    align: "left" | "center";
    verticalAlign: "top" | "center";
    density: "compact" | "comfortable" | "spacious";
    splitSide: "left" | "right";
    /** Width of the split panel, % of the screen. */
    splitWidth: number;
    labelPosition: "top" | "left";
    questionNumbers: boolean;
    transition: "none" | "fade" | "slide" | "rise" | "scale";
  };
  background: {
    type: "solid" | "gradient" | "image" | "pattern" | "animated";
    color: string;
    gradient: { kind: "linear" | "radial" | "conic"; angle: number; stops: GradientStop[] };
    image: { url: string; size: "cover" | "contain" | "repeat" | "auto"; position: string; blur: number; fixed: boolean };
    /** Laid over images and patterns, for contrast. */
    overlay: { color: string; opacity: number };
    pattern: { kind: "dots" | "grid" | "lines" | "diagonal" | "checker" | "cross" | "waves" | "noise"; color: string; size: number; opacity: number };
    animated: { kind: "gradient" | "aurora" | "blobs" | "stars"; colors: string[]; speed: number };
  };
  colors: {
    primary: string;
    /** Text on primary buttons. */
    onPrimary: string;
    text: string;
    muted: string;
    card: string;
    cardBorder: string;
    inputBg: string;
    inputBorder: string;
    inputText: string;
    error: string;
    success: string;
  };
  typography: {
    headingFont: string;
    bodyFont: string;
    /** Base font size in px. */
    baseSize: number;
    /** Heading scale relative to base. */
    headingScale: number;
    headingWeight: number;
    headingTransform: "none" | "uppercase" | "lowercase";
    letterSpacing: number;
    /** Fonts loaded from a URL (woff2/woff/ttf/otf). Families named here can be used above. */
    customFonts: { family: string; url: string; weight: number; style: "normal" | "italic" }[];
  };
  shape: {
    cardRadius: number;
    inputRadius: number;
    buttonRadius: number;
    borderWidth: number;
    cardShadow: "none" | "sm" | "md" | "lg" | "xl" | "hard" | "glow";
    /** 0–1; below 1 the card is see-through. */
    cardOpacity: number;
    /** Frosted glass blur behind the card, px. */
    cardBlur: number;
    cardPadding: number;
    cardBorderStyle: "solid" | "dashed" | "dotted" | "double";
    /** Soft shading along the inside edges of the card, in px. */
    innerShade: number;
  };
  inputs: {
    style: "outlined" | "filled" | "underlined" | "soft";
    size: "sm" | "md" | "lg";
    choiceStyle: "list" | "buttons" | "cards" | "pills";
  };
  buttons: {
    style: "filled" | "outline" | "soft" | "ghost" | "gradient";
    align: "left" | "center" | "right" | "stretch";
    shadow: "none" | "soft" | "hard";
    uppercase: boolean;
  };
  /** Decoration around the card. */
  chrome: {
    kind: "none" | "window" | "window-retro" | "terminal" | "browser" | "paper" | "sticker";
    /** Title bar text (window-like chromes). Empty uses the form title. */
    title: string;
    /** Title bar background (window-like chromes). */
    barColor: string;
    /** Makes the title bar a top-to-bottom gradient ending here. Empty for a flat bar. */
    barColorEnd: string;
    barText: string;
    /** Buttons on a "window" title bar: colored dots on the left, or minimize, maximize and close symbols on the right. */
    controls: "dots" | "symbols" | "none";
  };
  /** The form title and description. A band is a colored strip across the top of the card that also holds the logo. */
  header: { style: "plain" | "band"; color: string; text: string; texture: "none" | "stripes" | "grid" | "dots" };
  progress: { kind: "bar" | "steps" | "fraction" | "dots" | "none"; position: "top" | "card" | "bottom" };
  branding: {
    logo: string;
    logoHeight: number;
    logoPosition: "top-left" | "top-center" | "card";
    /** Banner across the top of the card. */
    cover: string;
    coverHeight: number;
    /** Hide the small "Made with" link. */
    hideBadge: boolean;
  };
  /** Extra CSS, scoped to the form. Use the documented .fw-* classes. */
  customCss: string;
};

export const DEFAULT_THEME: Theme = {
  name: "Default",
  colorScheme: "light",
  layout: {
    mode: "minimal",
    width: 640,
    align: "left",
    verticalAlign: "top",
    density: "comfortable",
    splitSide: "left",
    splitWidth: 42,
    labelPosition: "top",
    questionNumbers: false,
    transition: "fade",
  },
  background: {
    type: "solid",
    color: "#ffffff",
    gradient: { kind: "linear", angle: 135, stops: [{ color: "#ec3750", at: 0 }, { color: "#ff8c37", at: 100 }] },
    image: { url: "", size: "cover", position: "center", blur: 0, fixed: true },
    overlay: { color: "#000000", opacity: 0 },
    pattern: { kind: "dots", color: "#00000022", size: 20, opacity: 1 },
    animated: { kind: "gradient", colors: ["#ec3750", "#ff8c37", "#a633d6"], speed: 12 },
  },
  colors: {
    primary: "#2563eb",
    onPrimary: "#ffffff",
    text: "#18181b",
    muted: "#71717a",
    card: "#ffffff",
    cardBorder: "#e4e4e7",
    inputBg: "#ffffff",
    inputBorder: "#d4d4d8",
    inputText: "#18181b",
    error: "#dc2626",
    success: "#16a34a",
  },
  typography: {
    headingFont: "Inter",
    bodyFont: "Inter",
    baseSize: 16,
    headingScale: 1.75,
    headingWeight: 700,
    headingTransform: "none",
    letterSpacing: 0,
    customFonts: [],
  },
  shape: {
    cardRadius: 12,
    inputRadius: 6,
    buttonRadius: 6,
    borderWidth: 1,
    cardShadow: "sm",
    cardOpacity: 1,
    cardBlur: 0,
    cardPadding: 40,
    cardBorderStyle: "solid",
    innerShade: 0,
  },
  inputs: { style: "outlined", size: "md", choiceStyle: "list" },
  buttons: { style: "filled", align: "left", shadow: "none", uppercase: false },
  chrome: { kind: "none", title: "", barColor: "#2d2d2d", barColorEnd: "", barText: "#ffffff", controls: "dots" },
  header: { style: "plain", color: "#f4f4f5", text: "#18181b", texture: "none" },
  progress: { kind: "bar", position: "top" },
  branding: { logo: "", logoHeight: 40, logoPosition: "top-left", cover: "", coverHeight: 160, hideBadge: false },
  customCss: "",
};

/** Fonts offered in the picker. Any Google Fonts family name also works. */
export const FONT_CHOICES = [
  "Inter",
  "Phantom Sans",
  "DM Sans",
  "Space Grotesk",
  "Manrope",
  "Plus Jakarta Sans",
  "Outfit",
  "Poppins",
  "Nunito",
  "Work Sans",
  "IBM Plex Sans",
  "IBM Plex Mono",
  "JetBrains Mono",
  "Space Mono",
  "VT323",
  "Press Start 2P",
  "Silkscreen",
  "Fira Sans",
  "Source Serif 4",
  "Fraunces",
  "Playfair Display",
  "Lora",
  "Merriweather",
  "Instrument Serif",
  "Bricolage Grotesque",
  "Syne",
  "Archivo Black",
  "Bebas Neue",
  "Caveat",
  "Comic Neue",
  "system-ui",
  "Georgia",
];

/** Fonts that aren't on Google Fonts but we know where to load. */
export const HOSTED_FONTS: Record<string, { url: string; weight: number }[]> = {
  "Phantom Sans": [
    { url: "https://assets.hackclub.com/fonts/phantom_sans_0.7/Regular.woff", weight: 400 },
    { url: "https://assets.hackclub.com/fonts/phantom_sans_0.7/Bold.woff", weight: 700 },
  ],
};

const SYSTEM_FONTS = new Set(["system-ui", "Georgia", "Arial", "Helvetica", "Times New Roman", "Courier New", "monospace", "serif", "sans-serif"]);
export const isGoogleFont = (family: string, custom: string[] = []) => !!family && !SYSTEM_FONTS.has(family) && !(family in HOSTED_FONTS) && !custom.includes(family);

// ---------- sanitizing ----------

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i;
const NAMED = /^(transparent|white|black|currentColor)$/i;
export const isColor = (v: unknown): v is string => typeof v === "string" && (HEX.test(v.trim()) || RGB.test(v.trim()) || NAMED.test(v.trim()));

const color = (v: unknown, d: string) => (isColor(v) ? v.trim() : d);
const num = (v: unknown, d: number, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const one = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => ((allowed as readonly string[]).includes(v as string) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const font = (v: unknown, d: string) => (typeof v === "string" && /^[A-Za-z0-9 _-]{1,60}$/.test(v.trim()) ? v.trim() : d);
const text = (v: unknown, max: number, d = "") => (typeof v === "string" ? v.slice(0, max) : d);
/** https links and our own /files/ paths only: nothing else reaches CSS url(). */
export const cssUrl = (v: unknown) => {
  if (typeof v !== "string") return "";
  const u = v.trim();
  if (/^\/files\/[0-9a-f-]{36}(?:\/[^\s"'()\\]*)?$/i.test(u)) return u;
  try {
    const p = new URL(u);
    return p.protocol === "https:" && !/["'()\\\s]/.test(u) ? u : "";
  } catch {
    return "";
  }
};
const position = (v: unknown) => (typeof v === "string" && /^[a-z0-9% .-]{1,40}$/i.test(v.trim()) ? v.trim() : "center");

/** Takes anything shaped roughly like a theme and returns a complete, safe one. */
export function sanitizeTheme(raw: unknown, base: Theme = DEFAULT_THEME): Theme {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Theme, Record<string, unknown>>> & { name?: unknown; colorScheme?: unknown; customCss?: unknown };
  const L = r.layout ?? {};
  const B = r.background ?? {};
  const C = r.colors ?? {};
  const T = r.typography ?? {};
  const S = r.shape ?? {};
  const I = r.inputs ?? {};
  const Bt = r.buttons ?? {};
  const Ch = r.chrome ?? {};
  const H = r.header ?? {};
  const P = r.progress ?? {};
  const Br = r.branding ?? {};
  const g = (B.gradient ?? {}) as Record<string, unknown>;
  const im = (B.image ?? {}) as Record<string, unknown>;
  const ov = (B.overlay ?? {}) as Record<string, unknown>;
  const pt = (B.pattern ?? {}) as Record<string, unknown>;
  const an = (B.animated ?? {}) as Record<string, unknown>;
  const b = base;

  const stops = (Array.isArray(g.stops) ? g.stops : [])
    .slice(0, 8)
    .flatMap((s: { color?: unknown; at?: unknown }) => (isColor(s?.color) ? [{ color: s.color.trim(), at: num(s.at, 0, 0, 100) }] : []));
  const animColors = (Array.isArray(an.colors) ? an.colors : []).filter(isColor).slice(0, 6) as string[];
  const customFonts = (Array.isArray(T.customFonts) ? T.customFonts : [])
    .slice(0, 8)
    .flatMap((f: { family?: unknown; url?: unknown; weight?: unknown; style?: unknown }) => {
      const family = font(f?.family, "");
      const url = cssUrl(f?.url);
      return family && url ? [{ family, url, weight: num(f.weight, 400, 100, 900), style: one(f.style, ["normal", "italic"] as const, "normal") }] : [];
    });

  return {
    name: text(r.name, 80, b.name).trim() || "Untitled theme",
    colorScheme: one(r.colorScheme, ["light", "dark"] as const, b.colorScheme),
    layout: {
      mode: one(L.mode, LAYOUT_MODES, b.layout.mode),
      width: num(L.width, b.layout.width, 360, 1400),
      align: one(L.align, ["left", "center"] as const, b.layout.align),
      verticalAlign: one(L.verticalAlign, ["top", "center"] as const, b.layout.verticalAlign),
      density: one(L.density, ["compact", "comfortable", "spacious"] as const, b.layout.density),
      splitSide: one(L.splitSide, ["left", "right"] as const, b.layout.splitSide),
      splitWidth: num(L.splitWidth, b.layout.splitWidth, 20, 70),
      labelPosition: one(L.labelPosition, ["top", "left"] as const, b.layout.labelPosition),
      questionNumbers: bool(L.questionNumbers, b.layout.questionNumbers),
      transition: one(L.transition, ["none", "fade", "slide", "rise", "scale"] as const, b.layout.transition),
    },
    background: {
      type: one(B.type, ["solid", "gradient", "image", "pattern", "animated"] as const, b.background.type),
      color: color(B.color, b.background.color),
      gradient: {
        kind: one(g.kind, ["linear", "radial", "conic"] as const, b.background.gradient.kind),
        angle: num(g.angle, b.background.gradient.angle, 0, 360),
        stops: stops.length >= 2 ? stops : b.background.gradient.stops,
      },
      image: {
        url: cssUrl(im.url),
        size: one(im.size, ["cover", "contain", "repeat", "auto"] as const, b.background.image.size),
        position: position(im.position),
        blur: num(im.blur, b.background.image.blur, 0, 40),
        fixed: bool(im.fixed, b.background.image.fixed),
      },
      overlay: { color: color(ov.color, b.background.overlay.color), opacity: num(ov.opacity, b.background.overlay.opacity, 0, 1) },
      pattern: {
        kind: one(pt.kind, ["dots", "grid", "lines", "diagonal", "checker", "cross", "waves", "noise"] as const, b.background.pattern.kind),
        color: color(pt.color, b.background.pattern.color),
        size: num(pt.size, b.background.pattern.size, 4, 200),
        opacity: num(pt.opacity, b.background.pattern.opacity, 0, 1),
      },
      animated: {
        kind: one(an.kind, ["gradient", "aurora", "blobs", "stars"] as const, b.background.animated.kind),
        colors: animColors.length >= 2 ? animColors : b.background.animated.colors,
        speed: num(an.speed, b.background.animated.speed, 2, 120),
      },
    },
    colors: {
      primary: color(C.primary, b.colors.primary),
      onPrimary: color(C.onPrimary, b.colors.onPrimary),
      text: color(C.text, b.colors.text),
      muted: color(C.muted, b.colors.muted),
      card: color(C.card, b.colors.card),
      cardBorder: color(C.cardBorder, b.colors.cardBorder),
      inputBg: color(C.inputBg, b.colors.inputBg),
      inputBorder: color(C.inputBorder, b.colors.inputBorder),
      inputText: color(C.inputText, b.colors.inputText),
      error: color(C.error, b.colors.error),
      success: color(C.success, b.colors.success),
    },
    typography: {
      headingFont: font(T.headingFont, b.typography.headingFont),
      bodyFont: font(T.bodyFont, b.typography.bodyFont),
      baseSize: num(T.baseSize, b.typography.baseSize, 12, 24),
      headingScale: num(T.headingScale, b.typography.headingScale, 1, 3.5),
      headingWeight: Math.round(num(T.headingWeight, b.typography.headingWeight, 100, 900) / 100) * 100,
      headingTransform: one(T.headingTransform, ["none", "uppercase", "lowercase"] as const, b.typography.headingTransform),
      letterSpacing: num(T.letterSpacing, b.typography.letterSpacing, -0.1, 0.3),
      customFonts,
    },
    shape: {
      cardRadius: num(S.cardRadius, b.shape.cardRadius, 0, 48),
      inputRadius: num(S.inputRadius, b.shape.inputRadius, 0, 32),
      buttonRadius: num(S.buttonRadius, b.shape.buttonRadius, 0, 999),
      borderWidth: num(S.borderWidth, b.shape.borderWidth, 0, 6),
      cardShadow: one(S.cardShadow, ["none", "sm", "md", "lg", "xl", "hard", "glow"] as const, b.shape.cardShadow),
      cardOpacity: num(S.cardOpacity, b.shape.cardOpacity, 0, 1),
      cardBlur: num(S.cardBlur, b.shape.cardBlur, 0, 40),
      cardPadding: num(S.cardPadding, b.shape.cardPadding, 8, 96),
      innerShade: num(S.innerShade, b.shape.innerShade, 0, 32),
      cardBorderStyle: one(S.cardBorderStyle, ["solid", "dashed", "dotted", "double"] as const, b.shape.cardBorderStyle),
    },
    inputs: {
      style: one(I.style, ["outlined", "filled", "underlined", "soft"] as const, b.inputs.style),
      size: one(I.size, ["sm", "md", "lg"] as const, b.inputs.size),
      choiceStyle: one(I.choiceStyle, ["list", "buttons", "cards", "pills"] as const, b.inputs.choiceStyle),
    },
    buttons: {
      style: one(Bt.style, ["filled", "outline", "soft", "ghost", "gradient"] as const, b.buttons.style),
      align: one(Bt.align, ["left", "center", "right", "stretch"] as const, b.buttons.align),
      shadow: one(Bt.shadow, ["none", "soft", "hard"] as const, b.buttons.shadow),
      uppercase: bool(Bt.uppercase, b.buttons.uppercase),
    },
    chrome: {
      kind: one(Ch.kind, ["none", "window", "window-retro", "terminal", "browser", "paper", "sticker"] as const, b.chrome.kind),
      title: text(Ch.title, 80, b.chrome.title),
      barColor: color(Ch.barColor, b.chrome.barColor),
      barColorEnd: isColor(Ch.barColorEnd) ? Ch.barColorEnd.trim() : Ch.barColorEnd === "" ? "" : b.chrome.barColorEnd,
      barText: color(Ch.barText, b.chrome.barText),
      controls: one(Ch.controls, ["dots", "symbols", "none"] as const, b.chrome.controls),
    },
    header: {
      style: one(H.style, ["plain", "band"] as const, b.header.style),
      color: color(H.color, b.header.color),
      text: color(H.text, b.header.text),
      texture: one(H.texture, ["none", "stripes", "grid", "dots"] as const, b.header.texture),
    },
    progress: {
      kind: one(P.kind, ["bar", "steps", "fraction", "dots", "none"] as const, b.progress.kind),
      position: one(P.position, ["top", "card", "bottom"] as const, b.progress.position),
    },
    branding: {
      logo: cssUrl(Br.logo),
      logoHeight: num(Br.logoHeight, b.branding.logoHeight, 16, 160),
      logoPosition: one(Br.logoPosition, ["top-left", "top-center", "card"] as const, b.branding.logoPosition),
      cover: cssUrl(Br.cover),
      coverHeight: num(Br.coverHeight, b.branding.coverHeight, 40, 480),
      hideBadge: bool(Br.hideBadge, b.branding.hideBadge),
    },
    customCss: sanitizeCss(text(r.customCss, 20000)),
  };
}

/**
 * Custom CSS can restyle the form but must not escape its <style> tag, load scripts or pull in
 * other stylesheets. Remote url()s are allowed only over https (fonts and images).
 */
export function sanitizeCss(css: string): string {
  return css
    .replace(/<\/?\s*style/gi, "")
    .replace(/<!--|-->/g, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/behavior\s*:/gi, "")
    .replace(/-moz-binding/gi, "")
    .replace(/url\(\s*(['"]?)\s*(?!https:|\/files\/|data:image\/(?:png|jpeg|gif|webp|svg\+xml);)[^)]*\)/gi, "url()");
}
