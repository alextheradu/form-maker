// The AI designer and form writer (Claude). The theme designer reads whatever it's given (a GitHub
// repo, a website, screenshots, a description) and returns a complete Theme; the server then clamps
// every value with sanitizeTheme and copies any images/fonts it chose into our own storage.

import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_THEME, FONT_CHOICES, LAYOUT_MODES, sanitizeTheme, type Theme } from "../../shared/theme/schema";
import { NEEDS_SETUP } from "../../shared/forms/fields";
import { FIELD_TYPES } from "../../shared/forms/types";

let client: Anthropic | null = null;
export const aiEnabled = () => !!env.ai.apiKey;
function anthropic() {
  return (client ??= new Anthropic({ apiKey: env.ai.apiKey, baseURL: env.ai.baseUrl }));
}

/** Something to show the model: text, or an image as base64. */
type Part = { type: "text"; text: string } | { type: "image"; mime: string; data: string };

/**
 * Asks the model for JSON matching `schema` and returns it parsed. Works with the Anthropic API
 * (AI_PROVIDER=anthropic) or any OpenAI-compatible chat completions API such as Hack Club AI
 * (AI_PROVIDER=openai). Either way the answer is only trusted after the caller sanitizes it.
 */
async function askJson(opts: { system: string; parts: Part[]; schema: Record<string, unknown>; name: string; what: string }): Promise<unknown> {
  if (!aiEnabled()) throw createError({ statusCode: 503, statusMessage: "AI isn't set up on this instance (AI_API_KEY / ANTHROPIC_API_KEY is missing)" });
  const text = env.ai.provider === "openai" ? await askOpenAiCompatible(opts) : await askAnthropic(opts);
  try {
    return JSON.parse(text);
  } catch {
    // Some models wrap JSON in a code fence or add a sentence; take the outermost object.
    const m = /\{[\s\S]*\}/.exec(text.replace(/```(?:json)?/g, ""));
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* fall through */
      }
    }
    throw createError({ statusCode: 502, statusMessage: `The ${opts.what}'s answer wasn't valid. Try again.` });
  }
}

async function askAnthropic(opts: { system: string; parts: Part[]; schema: Record<string, unknown>; what: string }): Promise<string> {
  const model = env.ai.model;
  const supportsFallback = /^claude-(opus-5|fable-5|sonnet-5-5|mythos-5)/.test(model);
  const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = opts.parts.map((p) =>
    p.type === "text" ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: p.mime as "image/png", data: p.data } },
  );
  const stream = anthropic().beta.messages.stream({
    model,
    max_tokens: 32000,
    system: opts.system,
    messages: [{ role: "user", content }],
    output_config: { effort: env.ai.effort, format: { type: "json_schema", schema: opts.schema } },
    ...(supportsFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw createError({ statusCode: 422, statusMessage: `The ${opts.what} declined this request. Try something different.` });
  if (msg.stop_reason === "max_tokens") throw createError({ statusCode: 502, statusMessage: `The ${opts.what} ran out of room. Try again with less to read.` });
  return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

/** OpenAI-style chat completions (Hack Club AI, OpenRouter, OpenAI…), with strict JSON schema output. */
async function askOpenAiCompatible(opts: { system: string; parts: Part[]; schema: Record<string, unknown>; name: string; what: string }): Promise<string> {
  const onlyText = opts.parts.every((p) => p.type === "text");
  const user = onlyText
    ? opts.parts.map((p) => (p as { text: string }).text).join("\n\n")
    : opts.parts.map((p) => (p.type === "text" ? { type: "text", text: p.text } : { type: "image_url", image_url: { url: `data:${p.mime};base64,${p.data}` } }));
  const body = (withSchema: boolean) =>
    JSON.stringify({
      model: env.ai.model,
      max_tokens: 32000,
      reasoning_effort: env.ai.effort === "xhigh" || env.ai.effort === "max" ? "high" : env.ai.effort,
      messages: [
        { role: "system", content: withSchema ? opts.system : `${opts.system}\n\nReply with only a JSON object matching this JSON schema, no other text:\n${JSON.stringify(opts.schema)}` },
        { role: "user", content: user },
      ],
      ...(withSchema ? { response_format: { type: "json_schema", json_schema: { name: opts.name, strict: true, schema: opts.schema } } } : {}),
    });
  const call = (withSchema: boolean) =>
    fetch(`${env.ai.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.ai.apiKey}`, "Content-Type": "application/json" },
      body: body(withSchema),
      signal: AbortSignal.timeout(300_000),
    });
  let res = await call(true);
  // A model or gateway that rejects json_schema gets the schema in the prompt instead.
  if (res.status === 400) res = await call(false);
  const json = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
    error?: { message?: string } | string;
  } | null;
  if (!res.ok) {
    const detail = typeof json?.error === "string" ? json.error : (json?.error?.message ?? `HTTP ${res.status}`);
    if (res.status === 401 || res.status === 403) throw createError({ statusCode: 502, statusMessage: `The AI provider rejected the API key (${detail})` });
    if (res.status === 429) throw createError({ statusCode: 429, statusMessage: "The AI provider is rate limiting us. Try again in a minute." });
    throw createError({ statusCode: 502, statusMessage: `The AI provider said: ${String(detail).slice(0, 200)}` });
  }
  const choice = json?.choices?.[0];
  if (choice?.message?.refusal) throw createError({ statusCode: 422, statusMessage: `The ${opts.what} declined this request. Try something different.` });
  if (choice?.finish_reason === "length") throw createError({ statusCode: 502, statusMessage: `The ${opts.what} ran out of room. Try again with less to read.` });
  return choice?.message?.content ?? "";
}

// ---------- JSON schema helpers (structured outputs: every key required, no extras) ----------

type S = Record<string, unknown>;
const str = (description?: string): S => ({ type: "string", ...(description ? { description } : {}) });
const num = (description?: string): S => ({ type: "number", ...(description ? { description } : {}) });
const int = (description?: string): S => ({ type: "integer", ...(description ? { description } : {}) });
const bool = (description?: string): S => ({ type: "boolean", ...(description ? { description } : {}) });
const en = (values: readonly string[], description?: string): S => ({ type: "string", enum: [...values], ...(description ? { description } : {}) });
const arr = (items: S, description?: string): S => ({ type: "array", items, ...(description ? { description } : {}) });
const obj = (properties: Record<string, S>, description?: string): S => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
  ...(description ? { description } : {}),
});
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
      url: str("https URL of the background image, or empty. Prefer an image URL from the CANDIDATE ASSETS list."),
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
    customFonts: arr(obj({ family: str("Family name to use above"), url: str("https URL of a woff2/woff/ttf/otf file from the CANDIDATE ASSETS"), weight: int("100-900"), style: en(["normal", "italic"]) }), "Fonts loaded from files, e.g. ones shipped in the repo. Empty if none."),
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
  }),
  inputs: obj({ style: en(["outlined", "filled", "underlined", "soft"]), size: en(["sm", "md", "lg"]), choiceStyle: en(["list", "buttons", "cards", "pills"]) }),
  buttons: obj({ style: en(["filled", "outline", "soft", "ghost", "gradient"]), align: en(["left", "center", "right", "stretch"]), shadow: en(["none", "soft", "hard"]), uppercase: bool() }),
  chrome: obj({
    kind: en(["none", "window", "window-retro", "terminal", "browser", "paper", "sticker"], "Decoration around the card. window = modern app window with title bar; window-retro = classic OS window; terminal; browser; paper; sticker"),
    title: str("Title bar text for window-like chromes, or empty to use the form title"),
    barColor: color("Title bar background"),
    barText: color("Title bar text"),
  }),
  progress: obj({ kind: en(["bar", "steps", "fraction", "dots", "none"]), position: en(["top", "card", "bottom"]) }),
  branding: obj({
    logo: str("https URL of a logo image (from CANDIDATE ASSETS) or empty"),
    logoHeight: int("px 16-160"),
    logoPosition: en(["top-left", "top-center", "card"]),
    cover: str("https URL of a banner image across the top of the card, or empty"),
    coverHeight: int("px 40-480"),
    hideBadge: bool(),
  }),
  customCss: str(
    "Extra CSS to capture details the settings can't (gradients on title bars, bevels, textures, hover effects). Scoped to the form automatically. Target these classes: .fw-root (whole page), .fw-bg (background layer), .fw-card (content card), .fw-chrome-bar (title bar), .fw-chrome-title, .fw-chrome-buttons, .fw-header, .fw-title (form title h1), .fw-description, .fw-page-title, .fw-field, .fw-label, .fw-help, .fw-input (text inputs, textareas, selects), .fw-choice (each option), .fw-choice[data-selected], .fw-btn (all buttons), .fw-btn-primary, .fw-btn-secondary, .fw-progress, .fw-progress-fill, .fw-ending, .fw-error. CSS variables available: --fw-primary, --fw-text, --fw-card, --fw-input-bg, etc. No @import, no JavaScript. Keep it under 3000 characters; empty string if not needed.",
  ),
});

const FORM_SCHEMA = obj({
  title: str(),
  description: str("One or two sentences shown under the title"),
  pages: arr(
    obj({
      title: str("Page title, or empty"),
      fields: arr(
        obj({
          type: en(FIELD_TYPES.filter((t) => !NEEDS_SETUP.has(t))),
          label: str("The question (or text for a statement block; markdown **bold** works)"),
          help: str("Help text under the question, or empty"),
          ref: str("Short snake_case name for the answer, e.g. email, project_name"),
          required: bool(),
          placeholder: str("or empty"),
          options: arr(str(), "Choices for single_choice/multi_choice/dropdown/multi_select/ranking, rows for matrix, statements for consent; otherwise empty"),
          columns: arr(str(), "Matrix or table columns; otherwise empty"),
          min: { anyOf: [num(), { type: "null" }], description: "scale: 0 or 1; number: minimum; multi_choice: min picks; otherwise null" },
          max: { anyOf: [num(), { type: "null" }], description: "scale: 5-10; rating: 3-10; number/slider: maximum; text: max length; otherwise null" },
          width: en(["full", "half", "third", "two_thirds", "quarter", "three_quarters"], "Put short related fields side by side; widths in a row should add up to a full row"),
          hcaPrefill: en(["none", "name", "first_name", "last_name", "email", "slack_id", "address", "phone", "birthday"], "Prefill from the person's Hack Club account when it fits (name, email, address…), else none"),
        }),
      ),
    }),
  ),
  endingTitle: str("Thank-you screen title"),
  endingBody: str("Thank-you screen text; can pipe answers like {{name}} using refs"),
  signIn: bool("Should people sign in with Hack Club to fill it in? (true for anything tied to a Hack Clubber, like project submissions)"),
  reviewable: bool("Will organizers accept/reject responses (applications), rather than just collect them (surveys)?"),
});

// ---------- gathering context ----------

type Ctx = { text: string[]; images: { data: string; mime: string; label: string }[]; assets: { url: string; kind: "image" | "font"; note: string }[]; sources: string[] };

const TEXT_BUDGET = 140_000;

/** Shrinks an image so the model can look at it (≤1568px, well under the 5 MB limit). Null if it isn't a usable image. */
export async function forModel(buf: Buffer): Promise<{ data: string; mime: string } | null> {
  const mime = sniffMime(buf, "");
  if (!IMAGE_MIME.test(mime)) return null;
  try {
    const { default: sharp } = await import("sharp");
    const img = sharp(buf, { animated: false, limitInputPixels: 100_000_000 });
    const meta = await img.metadata();
    if ((meta.width ?? 0) <= 1568 && (meta.height ?? 0) <= 1568 && buf.length < 3_500_000) return { data: buf.toString("base64"), mime };
    const out = await img.resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
    return { data: out.toString("base64"), mime: "image/jpeg" };
  } catch {
    return buf.length < 3_500_000 ? { data: buf.toString("base64"), mime } : null;
  }
}

/** Big photos as backgrounds are slow; keep them under 2560px and re-encode as WebP. */
export async function webSized(buf: Buffer, mime: string): Promise<{ data: Buffer; mime: string; ext: string | null }> {
  if (!/^image\/(png|jpeg|webp)$/.test(mime) || buf.length < 600_000) return { data: buf, mime, ext: null };
  try {
    const { default: sharp } = await import("sharp");
    const out = await sharp(buf, { limitInputPixels: 100_000_000 }).resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    return out.length < buf.length ? { data: out, mime: "image/webp", ext: "webp" } : { data: buf, mime, ext: null };
  } catch {
    return { data: buf, mime, ext: null };
  }
}
const IMAGE_MIME = /^image\/(png|jpeg|gif|webp)$/;

function ghHeaders() {
  const h: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "formwork-ai-designer" };
  if (env.githubToken) h.Authorization = `Bearer ${env.githubToken}`;
  return h;
}

export function parseRepo(input: string): { owner: string; repo: string; ref?: string; path?: string } | null {
  const s = input.trim().replace(/\.git$/, "");
  // Links on github.com, or on GITHUB_URL's host when that's set (GitHub Enterprise, a mirror).
  const hosts = [...new Set(["github.com", new URL(env.github.web).host])].map((h) => h.replace(/^www\./, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const link = new RegExp(`^(?:https?:\\/\\/)?(?:www\\.)?(?:${hosts})\\/([A-Za-z0-9-]{1,39})\\/([A-Za-z0-9._-]{1,100})(?:\\/tree\\/([^/]+)(?:\\/(.*))?)?\\/?$`);
  const m = link.exec(s) ?? /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/.exec(s);
  if (!m) return null;
  return { owner: m[1]!, repo: m[2]!, ref: m[3], path: m[4] };
}

/** How useful a file is for understanding a design. Higher first; 0 = skip. */
function scoreFile(path: string, size: number): number {
  const p = path.toLowerCase();
  if (/(^|\/)(node_modules|vendor|dist|build|\.next|\.nuxt|coverage|\.git|test|tests|__tests__|fixtures|migrations?|drizzle)\//.test(p)) return 0;
  if (/\.(min\.(js|css)|map|lock)$/.test(p) || /(package-lock|pnpm-lock|yarn\.lock)/.test(p)) return 0;
  if (size > 200_000) return 0;
  let s = 0;
  if (/tailwind\.config|theme\.(ts|js|json|css|scss)|tokens?\.(ts|js|json|css)|variables\.(css|scss)|colors?\.(ts|js|json|css|scss)/.test(p)) s = 100;
  else if (/(global|globals|main|app|index|base|style|styles|variables|theme)\.(css|scss|sass|less)$/.test(p)) s = 90;
  else if (/\.(css|scss|sass|less|styl)$/.test(p)) s = 70;
  else if (/(^|\/)(app|layout|_app|_document|index|page|default)\.(vue|tsx|jsx|svelte|astro)$/.test(p)) s = 60;
  else if (/(window|button|card|header|nav|taskbar|layout|modal|dialog|form|input)\w*\.(vue|tsx|jsx|svelte)$/.test(p)) s = 55;
  else if (/(nuxt|next|vite|astro|svelte)\.config\.(ts|js|mjs)$/.test(p) || /(^|\/)index\.html$/.test(p)) s = 50;
  else if (/(^|\/)readme\.md$/.test(p)) s = 45;
  else if (/\.(vue|svelte|astro)$/.test(p)) s = 30;
  else if (/\.(tsx|jsx)$/.test(p) && /component|page|app|ui/.test(p)) s = 25;
  else if (/(^|\/)package\.json$/.test(p)) s = 20;
  return s ? s - Math.min(20, p.split("/").length * 2) : 0;
}

function scoreImage(path: string, size: number): number {
  const p = path.toLowerCase();
  if (!/\.(png|jpe?g|webp|gif)$/.test(p) || size > 25_000_000 || size < 800) return 0;
  if (/(node_modules|test|fixtures)\//.test(p)) return 0;
  let s = 10;
  if (/wallpaper|background|bg[-_.]|hero|banner|cover|splash/.test(p)) s = 100;
  else if (/screenshot|preview|og[-_.]|social|demo/.test(p)) s = 80;
  else if (/logo|brand|icon-512|mark/.test(p)) s = 60;
  else if (/public\/|static\/|assets\//.test(p)) s = 30;
  return s;
}

type RepoFile = { path: string; size: number };
type RepoSource = { ref: string; description: string; homepage: string; tree: RepoFile[]; read: (path: string) => Promise<Buffer | null> };

/** GitHub's API (GITHUB_API_URL): cheap file listing, contents from GITHUB_RAW_URL. Rate limited without GITHUB_TOKEN. */
async function repoViaApi(r: NonNullable<ReturnType<typeof parseRepo>>): Promise<RepoSource | { status: number }> {
  const api = `${env.github.api}/repos/${r.owner}/${r.repo}`;
  const meta = await fetch(api, { headers: ghHeaders(), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!meta?.ok) return { status: meta?.status ?? 0 };
  const info = (await meta.json()) as { default_branch: string; description?: string; homepage?: string };
  const ref = r.ref ?? info.default_branch;
  const treeRes = await fetch(`${api}/git/trees/${encodeURIComponent(ref)}?recursive=1`, { headers: ghHeaders(), signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!treeRes?.ok) return { status: treeRes?.status ?? 0 };
  const tree = ((await treeRes.json()) as { tree: { path: string; type: string; size?: number }[] }).tree
    .filter((t) => t.type === "blob")
    .map((t) => ({ path: t.path, size: t.size ?? 0 }));
  return {
    ref,
    description: info.description ?? "",
    homepage: info.homepage ?? "",
    tree,
    read: async (path) => {
      const res = await fetch(rawUrl(r, ref, path), { signal: AbortSignal.timeout(15_000) }).catch(() => null);
      return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
    },
  };
}

/**
 * The repo's tarball from GITHUB_CODELOAD_URL: no API calls, so no rate limit. Streams it, keeping
 * only files that could matter for the design, and gives up past 80 MB.
 */
async function repoViaTarball(r: NonNullable<ReturnType<typeof parseRepo>>): Promise<RepoSource | { status: number }> {
  const ref = r.ref ?? "HEAD";
  const res = await fetch(`${env.github.codeload}/${r.owner}/${r.repo}/tar.gz/${encodeURIComponent(ref)}`, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!res?.ok || !res.body) return { status: res?.status ?? 0 };
  const { createGunzip } = await import("node:zlib");
  const { Readable } = await import("node:stream");
  const keep = new Map<string, Buffer>();
  const tree: RepoFile[] = [];
  let kept = 0;
  let buf = Buffer.alloc(0);
  let total = 0;
  let paxPath: string | null = null;
  const wanted = (path: string, size: number) => scoreFile(path, size) > 0 || (scoreImage(path, size) >= 60 && size < 25_000_000) || (/\.(woff2?|ttf|otf)$/i.test(path) && size < 2_000_000);
  await new Promise<void>((resolve, reject) => {
    const gunzip = createGunzip();
    const src = Readable.fromWeb(res.body as never);
    let state: { name: string; size: number; type: string; remaining: number; chunks: Buffer[] | null; pad: number } | null = null;
    gunzip.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 80 * 1024 * 1024) {
        src.destroy();
        gunzip.destroy();
        return resolve();
      }
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (!state) {
          if (buf.length < 512) return;
          const header = buf.subarray(0, 512);
          buf = buf.subarray(512);
          if (header.every((b) => b === 0)) continue;
          const str = (a: number, b: number) => header.subarray(a, b).toString("utf8").replace(/\0.*$/s, "");
          const size = parseInt(str(124, 136).trim() || "0", 8) || 0;
          const type = str(156, 157) || "0";
          const prefix = str(345, 500);
          const name = paxPath ?? (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
          if (type !== "x" && type !== "g") paxPath = null;
          // Paths start with "<repo>-<sha>/"; drop that.
          const rel = name.split("/").slice(1).join("/");
          const isFile = type === "0" || type === "";
          const collect = type === "x" || (isFile && wanted(rel, size) && kept < 60 * 1024 * 1024);
          state = { name: rel, size, type, remaining: size, chunks: collect ? [] : null, pad: (512 - (size % 512)) % 512 };
          if (isFile && rel) tree.push({ path: rel, size });
        }
        const take = Math.min(state.remaining, buf.length);
        if (take > 0) {
          state.chunks?.push(buf.subarray(0, take));
          buf = buf.subarray(take);
          state.remaining -= take;
        }
        if (state.remaining > 0) return;
        if (buf.length < state.pad) return;
        buf = buf.subarray(state.pad);
        if (state.chunks) {
          const data = Buffer.concat(state.chunks);
          if (state.type === "x") {
            const m = /\d+ path=([^\n]+)\n/.exec(data.toString("utf8"));
            paxPath = m ? m[1]! : null;
          } else {
            keep.set(state.name, data);
            kept += data.length;
          }
        }
        state = null;
      }
    });
    gunzip.on("end", () => resolve());
    gunzip.on("error", reject);
    src.on("error", reject);
    src.pipe(gunzip);
  });
  if (!tree.length) return { status: 404 };
  return { ref, description: "", homepage: "", tree, read: async (path) => keep.get(path) ?? null };
}

const rawUrl = (r: { owner: string; repo: string }, ref: string, path: string) =>
  `${env.github.raw}/${r.owner}/${r.repo}/${encodeURIComponent(ref)}/${path.split("/").map(encodeURIComponent).join("/")}`;

async function fromRepo(input: string, ctx: Ctx) {
  const r = parseRepo(input);
  if (!r) throw createError({ statusCode: 400, statusMessage: "Use a GitHub repo like owner/repo or https://github.com/owner/repo" });
  let src = await repoViaApi(r);
  if ("status" in src) {
    if (src.status === 404) throw createError({ statusCode: 404, statusMessage: "That repo doesn't exist or isn't public" });
    // Rate limited or blocked: read the tarball instead.
    src = await repoViaTarball(r);
    if ("status" in src) throw createError({ statusCode: src.status === 404 ? 404 : 502, statusMessage: src.status === 404 ? "That repo doesn't exist or isn't public" : `Couldn't download the repo from GitHub (${src.status})` });
  }
  const { ref } = src;
  const tree = src.tree.filter((t) => !r.path || t.path.startsWith(r.path));
  const raw = (path: string) => rawUrl(r, ref, path);
  ctx.sources.push(`github:${r.owner}/${r.repo}${ref === "HEAD" ? "" : `@${ref}`}`);
  ctx.text.push(`# GitHub repo ${r.owner}/${r.repo} (${ref === "HEAD" ? "default branch" : `branch ${ref}`})\n${src.description}${src.homepage ? `\nHomepage: ${src.homepage}` : ""}\n\nFile list (first 400):\n${tree.slice(0, 400).map((t) => t.path).join("\n")}`);

  // Text files, best first, within the budget.
  const texts = tree
    .map((t) => ({ ...t, score: scoreFile(t.path, t.size) }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 60);
  let used = ctx.text.join("").length;
  const fetched = await Promise.all(texts.map(async (t) => ({ path: t.path, body: (await src.read(t.path))?.toString("utf8") ?? null })));
  for (const f of fetched) {
    if (f.body === null) continue;
    const chunk = `\n\n----- ${f.path} -----\n${f.body.slice(0, 25_000)}`;
    if (used + chunk.length > TEXT_BUDGET) continue;
    ctx.text.push(chunk);
    used += chunk.length;
  }

  // Images the model should look at (wallpapers, screenshots, logos) and fonts it can use.
  const imgs = tree
    .map((t) => ({ ...t, score: scoreImage(t.path, t.size) }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score);
  for (const t of imgs.slice(0, 20)) ctx.assets.push({ url: raw(t.path), kind: "image", note: t.path });
  for (const t of imgs.slice(0, 4)) {
    const buf = await src.read(t.path);
    if (!buf) continue;
    const small = await forModel(buf);
    if (small) ctx.images.push({ ...small, label: `Image from the repo: ${t.path} (URL: ${raw(t.path)})` });
  }
  for (const t of tree.filter((t) => /\.(woff2?|ttf|otf)$/i.test(t.path) && t.size < 2_000_000).slice(0, 12)) ctx.assets.push({ url: raw(t.path), kind: "font", note: t.path });
}

async function fromWebsite(input: string, ctx: Ctx) {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//.test(input) ? input : `https://${input}`);
  } catch {
    throw createError({ statusCode: 400, statusMessage: "That website link doesn't look right" });
  }
  const { res, body } = await safeFetch(url.toString(), { timeoutMs: 15_000, maxBytes: 2_000_000, headers: { "User-Agent": "Mozilla/5.0 (formwork AI designer)" } }).catch((e) => {
    throw createError({ statusCode: 400, statusMessage: `Couldn't load that website: ${e.message}` });
  });
  if (!res.ok) throw createError({ statusCode: 400, statusMessage: `That website answered ${res.status}` });
  const html = body.toString("utf8");
  ctx.sources.push(`web:${url.host}`);
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n").slice(0, 40_000);
  const links = [...html.matchAll(/<link[^>]+rel=["']?stylesheet["']?[^>]*>/gi)].map((m) => /href=["']([^"']+)["']/i.exec(m[0])?.[1]).filter((x): x is string => !!x).slice(0, 5);
  const sheets: string[] = [];
  for (const href of links) {
    const abs = new URL(href, url).toString();
    if (/fonts\.googleapis\.com/.test(abs)) {
      sheets.push(`/* Google Fonts: ${abs} */`);
      continue;
    }
    const css = await safeFetch(abs, { timeoutMs: 10_000, maxBytes: 400_000 }).catch(() => null);
    if (css?.res.ok) sheets.push(`/* ${abs} */\n${css.body.toString("utf8").slice(0, 30_000)}`);
  }
  const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<svg[\s\S]*?<\/svg>/gi, "<svg/>").slice(0, 40_000);
  ctx.text.push(`# Website ${url}\n\n## HTML (scripts removed)\n${stripped}\n\n## Inline styles\n${styles}\n\n## Stylesheets\n${sheets.join("\n\n")}`.slice(0, TEXT_BUDGET));
  const og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1];
  if (og) ctx.assets.push({ url: new URL(og, url).toString(), kind: "image", note: "og:image" });
  for (const m of html.matchAll(/<img[^>]+src=["']([^"']+\.(?:png|jpe?g|webp))["']/gi)) {
    if (ctx.assets.length > 20) break;
    ctx.assets.push({ url: new URL(m[1]!, url).toString(), kind: "image", note: "image on the page" });
  }
}

const SYSTEM = `You are a senior product designer. You design themes for an online form builder: given references (a codebase, a website, screenshots, or a description), you produce a theme that makes a form look like it belongs to that product. Match its palette, typography, shapes, textures, shadows and personality closely, while keeping the form readable and accessible (text contrast at least 4.5:1 against its background, focus states visible).

How to work:
- Study the references first: CSS variables, color tokens, fonts (including ones shipped as files), radii, borders, shadows, background images, signature UI (e.g. app windows with title bars, retro bevels, terminals, stickers).
- Pick the layout mode that suits the product (classic card for most; focus for bold one-question-at-a-time experiences; split when there's a strong image; minimal for editorial sites).
- Use real assets when they define the look: set background.type to "image" with a wallpaper/background from the CANDIDATE ASSETS, a logo, or fonts shipped in the repo via typography.customFonts. Only use URLs from the CANDIDATE ASSETS list or well-known public CDNs. Never invent URLs.
- If the product looks like a desktop OS with windows, use chrome "window" or "window-retro" and style the title bar (barColor/barText, plus customCss for gradients and bevels).
- customCss is for details the settings can't express. Keep it tight and only target the documented classes.
- Every color field must be a valid hex color (#rgb, #rrggbb or #rrggbbaa) or "transparent".`;

export type ThemeRequest = { prompt?: string; repo?: string; url?: string; images?: { data: string; mime: string }[]; base?: unknown; formTitle?: string };

/** Reads the references (repo, website, screenshots) into what the model will see. */
export async function gatherContext(req: ThemeRequest): Promise<Ctx> {
  const ctx: Ctx = { text: [], images: [], assets: [], sources: [] };
  if (req.repo?.trim()) await fromRepo(req.repo, ctx);
  if (req.url?.trim()) await fromWebsite(req.url, ctx);
  for (const [i, img] of (req.images ?? []).slice(0, 6).entries()) {
    if (typeof img?.data !== "string" || !IMAGE_MIME.test(img.mime ?? "")) continue;
    const data = img.data.replace(/^data:[^,]+,/, "");
    if (data.length > 14_000_000) throw createError({ statusCode: 413, statusMessage: "Screenshots can be at most 10 MB each" });
    const small = await forModel(Buffer.from(data, "base64"));
    if (small) ctx.images.push({ ...small, label: `Screenshot ${i + 1} from the user` });
  }
  if (!ctx.text.length && !ctx.images.length && !req.prompt?.trim()) {
    throw createError({ statusCode: 400, statusMessage: "Give the designer something to go on: a description, a repo, a website or screenshots" });
  }
  return ctx;
}

export async function designTheme(req: ThemeRequest, user: { id: string }) {
  const ctx = await gatherContext(req);

  const content: Part[] = [];
  for (const img of ctx.images) {
    content.push({ type: "text", text: img.label });
    content.push({ type: "image", mime: img.mime, data: img.data });
  }
  if (ctx.text.length) content.push({ type: "text", text: `REFERENCE MATERIAL\n\n${ctx.text.join("\n")}` });
  content.push({
    type: "text",
    text: [
      ctx.assets.length ? `CANDIDATE ASSETS (you may use these URLs):\n${ctx.assets.map((a) => `- [${a.kind}] ${a.url}  (${a.note})`).join("\n")}` : "CANDIDATE ASSETS: none.",
      req.base ? `CURRENT THEME (adjust it rather than starting over if the request is a tweak):\n${JSON.stringify(sanitizeTheme(req.base))}` : "",
      req.formTitle ? `The form is called "${req.formTitle.slice(0, 200)}".` : "",
      `REQUEST: ${req.prompt?.trim() || "Design a theme that matches the references as closely as possible."}`,
      "Return the complete theme.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  const raw = await askJson({ system: SYSTEM, parts: content, schema: THEME_SCHEMA, name: "form_theme", what: "designer" });
  const theme = await importAssets(sanitizeTheme(raw, DEFAULT_THEME), ctx, user);
  return { theme, sources: ctx.sources, usedImages: ctx.images.length, assetsFound: ctx.assets.length };
}

/** Copies images and fonts the theme points at (from the repo or site) into our storage, so forms don't hotlink. */
async function importAssets(theme: Theme, ctx: Ctx, user: { id: string }): Promise<Theme> {
  const known = new Set(ctx.assets.map((a) => a.url));
  const cache = new Map<string, string>();
  const copy = async (url: string): Promise<string> => {
    if (!url || url.startsWith("/files/") || !known.has(url)) return url;
    if (cache.has(url)) return cache.get(url)!;
    try {
      const { res, body } = await safeFetch(url, { timeoutMs: 30_000, maxBytes: 25 * 1024 * 1024 });
      if (!res.ok) return url;
      const mime = sniffMime(body, res.headers.get("content-type") ?? "");
      if (!/^(image\/(png|jpeg|gif|webp)|font\/(woff2?|ttf|otf))$/.test(mime)) return url;
      let name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "asset");
      const sized = await webSized(body, mime);
      if (sized.ext) name = name.replace(/\.[a-z0-9]+$/i, "") + `.${sized.ext}`;
      const row = await storeFile({ formId: null, kind: "asset", uploaderId: user.id, tokenHash: null, name, mime: sized.mime, data: sized.data });
      const local = fileUrl(row);
      cache.set(url, local);
      return local;
    } catch {
      return url;
    }
  };
  theme.background.image.url = await copy(theme.background.image.url);
  theme.branding.logo = await copy(theme.branding.logo);
  theme.branding.cover = await copy(theme.branding.cover);
  for (const f of theme.typography.customFonts) f.url = await copy(f.url);
  // Re-run the gate: local /files/ URLs are allowed, anything odd is dropped.
  return sanitizeTheme(theme);
}

// ---------- AI form writer ----------

type AiField = {
  type: (typeof FIELD_TYPES)[number];
  label: string;
  help: string;
  ref: string;
  required: boolean;
  placeholder: string;
  options: string[];
  columns: string[];
  min: number | null;
  max: number | null;
  width: "full" | "half" | "third" | "two_thirds";
  hcaPrefill: string;
};
type AiForm = { title: string; description: string; pages: { title: string; fields: AiField[] }[]; endingTitle: string; endingBody: string; signIn: boolean; reviewable: boolean };

const FORM_SYSTEM = `You write online forms for a form builder used by Hack Club (a nonprofit network of teen coders) and anyone else. Given a description, write a complete, well-organized form: clear friendly questions, sensible field types, required only where it matters, related short fields side by side (width half/third), logical pages for long forms (3-8 questions per page), and a warm thank-you screen. Use statement blocks for context where helpful. Field types: ${FIELD_TYPES.join(", ")}. Use "github" for code repos, "file" for uploads, "scale" (min 0 max 10) for NPS, "rating" for stars, "availability" for weekly schedules, "timezone" for time zones, "address" for shipping, "consent" for agreements (options are the statements). For Hack Club programs, prefill name/email/address from the person's Hack Club account.`;

export async function writeForm(prompt: string) {
  return (await askJson({ system: FORM_SYSTEM, parts: [{ type: "text", text: prompt.slice(0, 8000) }], schema: FORM_SCHEMA, name: "form", what: "AI" })) as AiForm;
}
