// Starting themes. Each is a partial theme; sanitizeTheme fills the rest from CARD (or the default).

import { DEFAULT_THEME, sanitizeTheme, type Theme } from "./schema";

type DeepPartial<T> = { [K in keyof T]?: T[K] extends (infer U)[] ? U[] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

const P: Record<string, DeepPartial<Theme>> = {
  default: { name: "Default" },
  dark: {
    name: "Dark",
    colorScheme: "dark",
    background: { type: "solid", color: "#111113" },
    colors: { primary: "#3b82f6", text: "#f4f4f5", muted: "#a1a1aa", card: "#18181b", cardBorder: "#27272a", inputBg: "#18181b", inputBorder: "#3f3f46", inputText: "#f4f4f5", error: "#f87171", success: "#4ade80" },
  },
  hackclub: {
    name: "Hack Club",
    background: { type: "solid", color: "#f9fafc" },
    colors: { primary: "#ec3750", text: "#1f2d3d", muted: "#8492a6", cardBorder: "#e0e6ed", inputBorder: "#e0e6ed" },
    typography: { headingFont: "Phantom Sans", bodyFont: "Phantom Sans", headingWeight: 700 },
    shape: { cardRadius: 12, inputRadius: 8, buttonRadius: 99, cardShadow: "md" },
    branding: { logo: "https://assets.hackclub.com/flag-orpheus-top.svg", logoHeight: 64, logoPosition: "top-left" },
  },
  hackclubDark: {
    name: "Hack Club Dark",
    colorScheme: "dark",
    background: { type: "solid", color: "#121217" },
    colors: {
      primary: "#ec3750",
      text: "#f9fafc",
      muted: "#8492a6",
      card: "#17171d",
      cardBorder: "#252429",
      inputBg: "#252429",
      inputBorder: "#3c4858",
      inputText: "#f9fafc",
    },
    typography: { headingFont: "Phantom Sans", bodyFont: "Phantom Sans" },
    shape: { cardRadius: 12, inputRadius: 8, buttonRadius: 99, cardShadow: "lg" },
    branding: { logo: "https://assets.hackclub.com/flag-orpheus-top.svg", logoHeight: 64 },
  },
  midnight: {
    name: "Midnight",
    colorScheme: "dark",
    background: { type: "gradient", gradient: { kind: "radial", angle: 0, stops: [{ color: "#1e1b4b", at: 0 }, { color: "#030712", at: 70 }] } },
    colors: { primary: "#818cf8", onPrimary: "#0b1020", text: "#e5e7eb", muted: "#9ca3af", card: "#0f172a", cardBorder: "#1e293b", inputBg: "#111827", inputBorder: "#334155", inputText: "#f3f4f6" },
    typography: { headingFont: "Space Grotesk", bodyFont: "Inter" },
    shape: { cardOpacity: 0.75, cardBlur: 16, cardShadow: "xl" },
  },
  glass: {
    name: "Glass",
    colorScheme: "dark",
    background: { type: "animated", color: "#140c2e", animated: { kind: "aurora", colors: ["#7c3aed", "#db2777", "#0ea5e9", "#22c55e"], speed: 18 } },
    colors: { primary: "#ffffff", onPrimary: "#111827", text: "#ffffff", muted: "#e5e7ebcc", card: "#ffffff", cardBorder: "#ffffff40", inputBg: "#ffffff1a", inputBorder: "#ffffff4d", inputText: "#ffffff" },
    typography: { headingFont: "Outfit", bodyFont: "Outfit" },
    shape: { cardOpacity: 0.12, cardBlur: 24, cardRadius: 28, inputRadius: 14, buttonRadius: 14, cardShadow: "lg" },
    inputs: { style: "soft" },
  },
  paper: {
    name: "Paper",
    background: { type: "pattern", color: "#fbf7ef", pattern: { kind: "lines", color: "#d9cfbf", size: 28, opacity: 0.6 } },
    colors: { primary: "#1f2937", text: "#1f2937", muted: "#6b6255", card: "#fffdf8", cardBorder: "#e7dccb", inputBg: "#fffdf8", inputBorder: "#cbbfa9" },
    typography: { headingFont: "Fraunces", bodyFont: "Source Serif 4", headingWeight: 600 },
    shape: { cardRadius: 4, inputRadius: 2, buttonRadius: 2, cardShadow: "sm" },
    inputs: { style: "underlined" },
    chrome: { kind: "paper" },
  },
  brutalist: {
    name: "Brutalist",
    background: { type: "solid", color: "#ffe66d" },
    colors: { primary: "#ff5d8f", onPrimary: "#000000", text: "#000000", muted: "#333333", card: "#ffffff", cardBorder: "#000000", inputBg: "#ffffff", inputBorder: "#000000", inputText: "#000000" },
    typography: { headingFont: "Archivo Black", bodyFont: "Space Grotesk", headingTransform: "uppercase" },
    shape: { cardRadius: 0, inputRadius: 0, buttonRadius: 0, borderWidth: 3, cardShadow: "hard" },
    buttons: { shadow: "hard", uppercase: true },
    inputs: { choiceStyle: "buttons" },
  },
  terminal: {
    name: "Terminal",
    colorScheme: "dark",
    background: { type: "pattern", color: "#050805", pattern: { kind: "lines", color: "#00ff6608", size: 3, opacity: 1 } },
    colors: { primary: "#33ff66", onPrimary: "#001a08", text: "#b6ffc8", muted: "#5fbf7a", card: "#020402", cardBorder: "#1a4d2a", inputBg: "#000000", inputBorder: "#1f6b38", inputText: "#33ff66", error: "#ff5f56" },
    typography: { headingFont: "VT323", bodyFont: "IBM Plex Mono", baseSize: 15, headingScale: 2.2, headingWeight: 400 },
    shape: { cardRadius: 6, inputRadius: 0, buttonRadius: 0, cardShadow: "glow" },
    chrome: { kind: "terminal", barColor: "#0c1a10", barText: "#5fbf7a" },
    inputs: { style: "underlined" },
  },
  retroOs: {
    name: "Retro OS",
    background: { type: "solid", color: "#008080" },
    colors: { primary: "#000080", text: "#000000", muted: "#404040", card: "#c0c0c0", cardBorder: "#808080", inputBg: "#ffffff", inputBorder: "#808080", inputText: "#000000" },
    typography: { headingFont: "Silkscreen", bodyFont: "IBM Plex Sans", baseSize: 15, headingScale: 1.4 },
    shape: { cardRadius: 0, inputRadius: 0, buttonRadius: 0, borderWidth: 2, cardShadow: "hard" },
    chrome: { kind: "window-retro", barColor: "#000080", barText: "#ffffff" },
  },
  sunset: {
    name: "Sunset",
    background: { type: "gradient", gradient: { kind: "linear", angle: 160, stops: [{ color: "#ff8c37", at: 0 }, { color: "#ec3750", at: 55 }, { color: "#a633d6", at: 100 }] } },
    colors: { primary: "#ec3750" },
    typography: { headingFont: "Bricolage Grotesque", bodyFont: "DM Sans" },
    shape: { cardRadius: 24, inputRadius: 12, buttonRadius: 99, cardShadow: "xl" },
    layout: { verticalAlign: "center" },
  },
  forest: {
    name: "Forest",
    layout: { mode: "split", splitSide: "left", splitWidth: 45 },
    background: { type: "solid", color: "#f3f6f1" },
    colors: { primary: "#2f6b3b", text: "#1b2a1e", muted: "#5b6d5e", card: "#f3f6f1", cardBorder: "#dbe5d8", inputBorder: "#c7d4c3" },
    typography: { headingFont: "Fraunces", bodyFont: "Manrope" },
    shape: { cardShadow: "none" },
  },
  focus: {
    name: "Focus",
    layout: { mode: "focus", verticalAlign: "center", width: 720, transition: "slide" },
    background: { type: "solid", color: "#0b0b0f" },
    colorScheme: "dark",
    colors: { primary: "#33d6a6", onPrimary: "#04140f", text: "#f4f4f5", muted: "#a1a1aa", card: "#0b0b0f", cardBorder: "#27272a", inputBg: "transparent", inputBorder: "#3f3f46", inputText: "#f4f4f5" },
    typography: { headingFont: "Plus Jakarta Sans", bodyFont: "Plus Jakarta Sans", baseSize: 18, headingScale: 1.6 },
    inputs: { style: "underlined", size: "lg", choiceStyle: "buttons" },
    shape: { cardShadow: "none" },
  },
  minimal: {
    name: "Minimal",
    layout: { mode: "minimal", width: 620 },
    background: { type: "solid", color: "#ffffff" },
    colors: { primary: "#111111", text: "#111111", muted: "#6b7280", card: "#ffffff", cardBorder: "#ffffff", inputBorder: "#e5e7eb" },
    typography: { headingFont: "Instrument Serif", bodyFont: "Inter", headingWeight: 400, headingScale: 2.4 },
    shape: { cardShadow: "none", inputRadius: 6, buttonRadius: 6 },
  },
  chat: {
    name: "Chat",
    layout: { mode: "chat", width: 640 },
    background: { type: "pattern", color: "#eef2f7", pattern: { kind: "dots", color: "#c7d2e0", size: 22, opacity: 1 } },
    colors: { primary: "#338eda" },
    typography: { headingFont: "Nunito", bodyFont: "Nunito" },
    shape: { cardRadius: 20, inputRadius: 18, buttonRadius: 99 },
  },
};

/** What most presets build on: a white card on a tinted page. */
const CARD = sanitizeTheme({
  layout: { mode: "classic", width: 680 },
  background: { color: "#f4f4f5" },
  colors: { primary: "#ec3750", text: "#1f2d3d", inputText: "#1f2d3d" },
  shape: { cardRadius: 16, inputRadius: 10, buttonRadius: 10, cardShadow: "md" },
});
const PLAIN = new Set(["default", "dark"]);

export const PRESETS: { key: string; theme: Theme }[] = Object.entries(P).map(([key, partial]) => ({ key, theme: sanitizeTheme(partial, PLAIN.has(key) ? DEFAULT_THEME : CARD) }));

export function presetTheme(key: string): Theme {
  return PRESETS.find((p) => p.key === key)?.theme ?? DEFAULT_THEME;
}
