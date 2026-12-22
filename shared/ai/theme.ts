// What an AI is told when it designs a theme: the server's designer and people's own agents get the
// same rules and the same schema.

import { FONT_CHOICES, LAYOUT_MODES, sanitizeTheme, type Theme } from "../theme/schema";
import { arr, bool, en, int, num, obj, str } from "./schema";

const color = (d: string) => str(`${d}. Hex like #1f2d3d or #ffffff80 (with alpha), or "transparent".`);

export const THEME_SCHEMA = obj({
  name: str("Short theme name"),
  colorScheme: en(["light", "dark"]),
  layout: obj({
    mode: en(LAYOUT_MODES, "classic: card on a background. focus: one question per screen, big type. split: content beside a big image/color panel. minimal: no card, content on the background. chat: questions as chat bubbles."),
    width: int("Content width in px, 420-1100"),
    align: en(["left", "center"], "Text alignment"),
    verticalAlign: en(["top", "center"]),
    density: en(["compact", "comfortable", "spacious"]),
    splitSide: en(["left", "right"], "Split mode: which side the image panel is on"),
    splitWidth: int("Split mode: panel width in % (20-70)"),
    labelPosition: en(["top", "left"]),
    questionNumbers: bool(),
    transition: en(["none", "fade", "slide", "rise", "scale"]),
  }),
  background: obj({
    type: en(["solid", "gradient", "image", "pattern", "animated"]),
    color: color("Base background color (always set; shows under images and patterns)"),
    gradient: obj({ kind: en(["linear", "radial", "conic"]), angle: int("0-360"), stops: arr(obj({ color: color("Stop color"), at: int("Position 0-100") }), "2-6 stops") }),
    image: obj({
      url: str("https URL of the background image, or empty. Only a URL you have actually seen."),
      size: en(["cover", "contain", "repeat", "auto"]),
      position: str("CSS background-position, e.g. center"),
      blur: int("px, 0-40"),
      fixed: bool(),
    }),
    overlay: obj({ color: color("Overlay over image/pattern for contrast"), opacity: num("0-1") }),
    pattern: obj({ kind: en(["dots", "grid", "lines", "diagonal", "checker", "cross", "waves", "noise"]), color: color("Pattern ink"), size: int("px, 4-200"), opacity: num("0-1") }),
    animated: obj({ kind: en(["gradient", "aurora", "blobs", "stars"]), colors: arr(color("Color"), "2-4 colors"), speed: int("Seconds per loop, 4-60") }),
  }),
  colors: obj({
    primary: color("Accent: buttons, selected options, focus"),
    onPrimary: color("Text on primary buttons (must contrast with primary)"),
    text: color("Main text on the card (must contrast with card)"),
    muted: color("Secondary text"),
    card: color("Card / content background"),
    cardBorder: color("Card border"),
    inputBg: color("Input background"),
    inputBorder: color("Input border"),
    inputText: color("Input text"),
    error: color("Error text"),
    success: color("Success color"),
  }),
  typography: obj({
    headingFont: str(`Font family. Any Google Fonts family, a family from customFonts, or one of: ${FONT_CHOICES.join(", ")}`),
    bodyFont: str("Font family for body text and inputs"),
    baseSize: int("px, 13-20"),
    headingScale: num("Heading size multiple of base, 1.2-3"),
    headingWeight: int("100-900"),
    headingTransform: en(["none", "uppercase", "lowercase"]),
    letterSpacing: num("em, -0.05 to 0.2"),
    customFonts: arr(obj({ family: str("Family name to use above"), url: str("https URL of a woff2/woff/ttf/otf file that you have actually seen"), weight: int("100-900"), style: en(["normal", "italic"]) }), "Fonts loaded from files, e.g. ones shipped in the repo. Empty if none."),
  }),
  shape: obj({
    cardRadius: int("px 0-48"),
    inputRadius: int("px 0-32"),
    buttonRadius: int("px 0-999 (999 = pill)"),
    borderWidth: int("px 0-6"),
    cardShadow: en(["none", "sm", "md", "lg", "xl", "hard", "glow"], "hard = solid offset shadow (retro/brutalist)"),
    cardOpacity: num("0-1; below 1 makes the card see-through"),
    cardBlur: int("Frosted-glass blur px 0-40 (use with cardOpacity < 1)"),
    cardPadding: int("px 16-80"),
    cardBorderStyle: en(["solid", "dashed", "dotted", "double"]),
    innerShade: int("Soft dark shading along the inside edges of the card, px 0-20. 0 unless the product has inset window or panel shading"),
  }),
  inputs: obj({ style: en(["outlined", "filled", "underlined", "soft"]), size: en(["sm", "md", "lg"]), choiceStyle: en(["list", "buttons", "cards", "pills"]) }),
  buttons: obj({ style: en(["filled", "outline", "soft", "ghost", "gradient"]), align: en(["left", "center", "right", "stretch"]), shadow: en(["none", "soft", "hard"]), uppercase: bool() }),
  chrome: obj({
    kind: en(["none", "window", "window-retro", "terminal", "browser", "paper", "sticker"], "Decoration around the card. window = modern app window with title bar; window-retro = classic OS window; terminal; browser; paper; sticker"),
    title: str("Title bar text for window-like chromes. The form's own title shows right below, so use something short from the product instead, such as its name or a phrase it uses. Never invent a slogan."),
    barColor: color("Title bar background"),
    barColorEnd: str("Makes the title bar a top-to-bottom gradient ending in this hex color, or empty for a flat bar"),
    barText: color("Title bar text"),
    controls: en(["dots", "symbols", "none"], "Buttons on kind window. dots: macOS traffic lights on the left. symbols: minimize, maximize and close on the right, like Windows"),
  }),
  header: obj({
    style: en(["plain", "band"], "plain: the title sits on the card. band: the title sits on a full-width strip of color across the top of the card, with the logo beside it when branding.logoPosition is card"),
    color: color("Band background"),
    text: color("Title and description on the band"),
    texture: en(["none", "stripes", "grid", "dots"], "A faint texture on the band"),
  }),
  progress: obj({ kind: en(["bar", "steps", "fraction", "dots", "none"]), position: en(["top", "card", "bottom"]) }),
  branding: obj({
    logo: str("https URL of a logo image that you have actually seen, or empty"),
    logoHeight: int("px 16-160"),
    logoPosition: en(["top-left", "top-center", "card"]),
    cover: str("https URL of a banner image across the top of the card, or empty"),
    coverHeight: int("px 40-480"),
    hideBadge: bool("Leave false"),
  }),
  customCss: str(
    "Optional finishing touches, at most 10 short rules, or empty. Only colors, backgrounds, borders, border-radius, outlines, box-shadow, font-weight, transitions and hover filters are kept; anything about size, spacing or position is removed. Each selector must start with one of: .fw-card, .fw-chrome-bar, .fw-input, .fw-choice (selected: .fw-choice[data-selected]), .fw-btn-primary, .fw-btn-secondary, .fw-progress, .fw-progress-fill, .fw-label, .fw-title, .fw-page-title. No ::before or ::after.",
  ),
});

export const DESIGN_RULES = `You are a senior product designer. You design themes for an online form builder: given references (a codebase, a website, screenshots or a description), you make a form look like it belongs to that product. People have to fill the form in, so it must be calm and easy to read first, and on brand second.

How to work:
- Study the references: color tokens, fonts (including ones shipped as files), corners, borders, shadows, backgrounds and signature UI such as app windows, bevels or terminals.
- Pick the three or four traits that make the product recognizable and commit to those. Leave the rest plain. Copying every effect makes a mess.
- Pick the layout that suits it: classic (a card) for most, focus for bold one-question-at-a-time forms, split when there is a strong image, minimal for editorial sites.
- Use the settings before customCss. A title bar gradient is chrome.barColor to chrome.barColorEnd. A striped or colored strip behind the form title is header.style "band". Use one or the other as the main accent; when both are used, keep the band quiet.
- Look at the product's own welcome screen, header or hero and rebuild its composition: what is beside what, what is big, where the color is. A gray version of a colorful product is a failure.
- If the product ships a wide banner or header illustration, consider it as branding.cover, 90 to 160px tall.
- Match window controls: only use dots if the product really has macOS dots.
- Keep one border width everywhere and one radius for inputs and buttons, unless the product clearly differs.
- customFonts files usually hold one weight. For headings in such a font, use that weight.

Readability, checked after you answer:
- Text needs 4.5:1 contrast against what is directly behind it, and questions 7:1.
- Text sits on flat color. Never put it straight on a photo or a busy pattern, and never give dark text a shadow.
- Use a photo as background.image only with the classic layout and cardOpacity of 0.9 or more, or with split.
- Inputs need a visible edge or fill against the card.
- Body text is 15 to 17px. Decorative and pixel fonts are for headings only.

Details:
- Use real assets when they define the look: a wallpaper as the background, a logo, fonts from the repository through typography.customFonts. Only use URLs you have actually seen. Never make one up; leave the field empty instead.
- A logo is 28 to 48px tall, or 56 to 88px beside the title on a band when it is the product's emblem.
- Every color is a hex color (#rgb, #rrggbb or #rrggbbaa) or "transparent".`;

export type ThemeBrief = { prompt?: string; repo?: string; url?: string; base?: Theme; formTitle?: string };

/** The part of the request that's the same whoever is asked. */
export const themeRequest = (b: ThemeBrief) =>
  [
    b.base ? `CURRENT THEME. Change only what the request asks for, and keep any address starting with /files/ as it is:\n${JSON.stringify(sanitizeTheme(b.base))}` : "",
    b.formTitle ? `The form is called "${b.formTitle.slice(0, 200)}".` : "",
    `REQUEST: ${b.prompt?.trim() || "Design a theme that matches the references."}`,
  ]
    .filter(Boolean)
    .join("\n\n");

/** Goes with a screenshot of the first draft, so the second one is made by looking. */
export const REVIEW = `That is your draft on a sample form. (Hints inside empty fields are gray in reality, even if they look dark here.) Look at it as a critical art director, next to the references:
- Is it recognizably this product at a glance? What signature element is missing or looks generic?
- Is anything empty, cramped, misaligned, muddy, too heavy, or out of proportion? Is there a large flat area that should be smaller or carry the product's color or artwork?
- Do the logo, title and first question form a clear top-to-bottom order? Is the title bar text just repeating the title?
- Is every label, placeholder and button easy to read?
Fix what you find with the settings and return the complete improved theme. Keep what already works. Keep any address starting with /files/ exactly as it is.`;

/** A prompt to paste into any agent, whose reply can be pasted back. */
export const themePrompt = (b: ThemeBrief) => {
  const repo = b.repo?.trim();
  const links = [repo && `- GitHub repository: ${/^[\w-]+\/[\w.-]+$/.test(repo) ? `https://github.com/${repo}` : repo}`, b.url?.trim() && `- Website: ${b.url.trim()}`].filter(Boolean);
  return [
    DESIGN_RULES,
    links.length ? `REFERENCES. Open these and read the actual styles. If you can't open one, tell me and ask for screenshots or files instead of guessing. For files in a GitHub repository, use raw.githubusercontent.com addresses.\n${links.join("\n")}` : "If I attached screenshots or files, those are the references.",
    themeRequest(b),
    `Reply with the complete theme as one JSON object in a code block, matching this JSON schema. I'll paste your reply into the form builder.\n\n${JSON.stringify(THEME_SCHEMA)}`,
  ].join("\n\n");
};

/** Whether a pasted object is a theme at all, rather than something else. */
export function asTheme(value: Record<string, unknown> | null): Record<string, unknown> | null {
  const inner = value && !value.colors && value.theme && typeof value.theme === "object" ? (value.theme as Record<string, unknown>) : value;
  const parts = ["layout", "background", "colors", "typography", "shape"].filter((k) => inner?.[k] && typeof inner[k] === "object");
  return parts.length >= 2 ? inner : null;
}
