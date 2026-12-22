// The AI designer and form writer (Claude). The theme designer reads whatever it's given (a GitHub
// repo, a website, screenshots, a description) and returns a complete Theme; the server then clamps
// every value with sanitizeTheme and copies any images/fonts it chose into our own storage.

import Anthropic from "@anthropic-ai/sdk";
import { FORM_RULES, FORM_SCHEMA, type AiForm } from "../../shared/ai/form";
import { readReply } from "../../shared/ai/schema";
import { asTheme, DESIGN_RULES, REVIEW, THEME_SCHEMA, themeRequest } from "../../shared/ai/theme";
import { DEFAULT_THEME, sanitizeTheme, type Theme } from "../../shared/theme/schema";
import { tidyTheme } from "../../shared/theme/tidy";

/** Something to show the model: text, or an image as base64. */
type Part = { type: "text"; text: string } | { type: "image"; mime: string; data: string };

/**
 * Asks the model for JSON matching `schema` and returns it parsed. Works with the Anthropic API
 * (AI_PROVIDER=anthropic) or any OpenAI-compatible chat completions API such as Hack Club AI
 * (AI_PROVIDER=openai). Either way the answer is only trusted after the caller sanitizes it.
 */
async function askJson(opts: { key: string; system: string; parts: Part[]; schema: Record<string, unknown>; name: string; what: string }): Promise<Record<string, unknown>> {
  const text = env.ai.provider === "openai" ? await askOpenAiCompatible(opts) : await askAnthropic(opts);
  const answer = readReply(text);
  if (!answer) throw createError({ statusCode: 502, statusMessage: `The ${opts.what}'s answer wasn't valid. Try again.` });
  return answer;
}

async function askAnthropic(opts: { key: string; system: string; parts: Part[]; schema: Record<string, unknown>; what: string }): Promise<string> {
  const model = env.ai.model;
  const supportsFallback = /^claude-(opus-5|fable-5|sonnet-5-5|mythos-5)/.test(model);
  const content: Anthropic.Beta.Messages.BetaContentBlockParam[] = opts.parts.map((p) =>
    p.type === "text" ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: p.mime as "image/png", data: p.data } },
  );
  const stream = new Anthropic({ apiKey: opts.key, baseURL: env.ai.baseUrl }).beta.messages.stream({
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
async function askOpenAiCompatible(opts: { key: string; system: string; parts: Part[]; schema: Record<string, unknown>; name: string; what: string }): Promise<string> {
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
      headers: { Authorization: `Bearer ${opts.key}`, "Content-Type": "application/json" },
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
    if (res.status === 401 || res.status === 403) throw createError({ statusCode: 502, statusMessage: `${env.ai.name} didn't accept your key. Add a new one from your account menu.` });
    if (res.status === 429) throw createError({ statusCode: 429, statusMessage: `${env.ai.name} says your key has reached its limit. Try again in a bit.` });
    throw createError({ statusCode: 502, statusMessage: `The AI provider said: ${String(detail).slice(0, 200)}` });
  }
  const choice = json?.choices?.[0];
  if (choice?.message?.refusal) throw createError({ statusCode: 422, statusMessage: `The ${opts.what} declined this request. Try something different.` });
  if (choice?.finish_reason === "length") throw createError({ statusCode: 502, statusMessage: `The ${opts.what} ran out of room. Try again with less to read.` });
  return choice?.message?.content ?? "";
}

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

const SHEET = { columns: 6, cell: 220, gap: 12, max: 30 };
/** Small versions of many images in one, so the model can pick by looking instead of by file name. */
async function contactSheet(images: { path: string; buf: Buffer }[]) {
  const { default: sharp } = await import("sharp");
  const { columns, cell, gap } = SHEET;
  const sizes = new Map<string, string>();
  const tiles = (
    await Promise.all(
      images.slice(0, SHEET.max).map(async ({ path, buf }) => {
        try {
          const img = sharp(buf, { animated: false, limitInputPixels: 100_000_000 });
          const { width, height } = await img.metadata();
          sizes.set(path, `${width}x${height}`);
          return { path, input: await img.resize({ width: cell, height: cell, fit: "inside", withoutEnlargement: true }).png().toBuffer() };
        } catch {
          return null;
        }
      }),
    )
  ).filter((t) => t !== null);
  if (tiles.length < 2) return null;
  const rows = Math.ceil(tiles.length / columns);
  const at = (i: number) => ({ left: gap + (i % columns) * (cell + gap), top: gap + Math.floor(i / columns) * (cell + gap) });
  const data = await sharp({ create: { width: columns * (cell + gap) + gap, height: rows * (cell + gap) + gap, channels: 3, background: "#8a8a8a" } })
    .composite(tiles.map((t, i) => ({ input: t.input, ...at(i) })))
    .jpeg({ quality: 82 })
    .toBuffer();
  const legend = Array.from({ length: rows }, (_, r) => `Row ${r + 1}, left to right: ${tiles.slice(r * columns, (r + 1) * columns).map((t) => t.path).join(" | ")}`).join(". ");
  return { image: { data: data.toString("base64"), mime: "image/jpeg" }, legend, sizes };
}

/** Logos often have empty space around them, which throws off how they line up. */
async function trimmed(buf: Buffer): Promise<Buffer> {
  try {
    const { default: sharp } = await import("sharp");
    const img = sharp(buf, { limitInputPixels: 50_000_000 });
    if (!(await img.metadata()).hasAlpha) return buf;
    return await img.trim({ background: "#00000000", threshold: 8 }).png().toBuffer();
  } catch {
    return buf;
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
  if (/wallpaper|background|bg[-_.]|hero|header|banner|cover|splash/.test(p)) s = 100;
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
  const wanted = (path: string, size: number) => scoreFile(path, size) > 0 || (scoreImage(path, size) >= (size < 3_000_000 ? 1 : 60) && size < 25_000_000) || (/\.(woff2?|ttf|otf)$/i.test(path) && size < 2_000_000);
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
  const loaded = (await Promise.all(imgs.slice(0, 30).map(async (t) => ({ ...t, buf: await src.read(t.path) })))).filter((t): t is typeof t & { buf: Buffer } => !!t.buf);
  const sheet = await contactSheet(loaded);
  for (const t of loaded) ctx.assets.push({ url: raw(t.path), kind: "image", note: `${t.path}${sheet?.sizes.get(t.path) ? `, ${sheet.sizes.get(t.path)}` : ""}` });
  if (sheet) ctx.images.push({ ...sheet.image, label: `Every image in the repo, on gray. ${sheet.legend}` });
  for (const t of loaded.slice(0, 4)) {
    const small = await forModel(t.buf);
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

export type ThemeRequest = { prompt?: string; repo?: string; url?: string; images?: { data: string; mime: string }[]; base?: unknown; formTitle?: string; /** A first draft and a screenshot of it, to be improved by looking. */ draft?: unknown; look?: { data: string; mime: string } };

/** The review reads the same repo or site again a minute later, so it's kept for a little while. */
const recent = new Map<string, { at: number; ctx: Promise<Ctx> }>();
async function references(repo: string, url: string): Promise<Ctx> {
  const key = `${repo}\n${url}`;
  for (const [k, v] of recent) if (Date.now() - v.at > 10 * 60_000 || recent.size > 6) recent.delete(k);
  if (!recent.has(key)) {
    const load = async () => {
      const ctx: Ctx = { text: [], images: [], assets: [], sources: [] };
      if (repo) await fromRepo(repo, ctx);
      if (url) await fromWebsite(url, ctx);
      return ctx;
    };
    const ctx = load();
    recent.set(key, { at: Date.now(), ctx });
    ctx.catch(() => recent.delete(key));
  }
  const kept = await recent.get(key)!.ctx;
  return { text: [...kept.text], images: [...kept.images], assets: [...kept.assets], sources: [...kept.sources] };
}

/** Reads the references (repo, website, screenshots) into what the model will see. */
export async function gatherContext(req: ThemeRequest): Promise<Ctx> {
  const ctx = await references(req.repo?.trim() ?? "", req.url?.trim() ?? "");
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

export async function designTheme(req: ThemeRequest, user: { id: string }, key: string) {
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
      themeRequest({ ...req, base: req.base ? sanitizeTheme(req.base) : undefined }),
      "Return the complete theme.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  });

  if (req.draft && typeof req.look?.data === "string" && IMAGE_MIME.test(req.look.mime ?? "")) {
    const look = await forModel(Buffer.from(req.look.data, "base64"));
    if (look) content.push({ type: "text", text: `YOUR DRAFT:\n${JSON.stringify(sanitizeTheme(req.draft))}` }, { type: "image", ...look }, { type: "text", text: REVIEW });
  }

  const raw = await askJson({ key, system: DESIGN_RULES, parts: content, schema: THEME_SCHEMA, name: "form_theme", what: "designer" });
  return { ...(await finishTheme(raw, user)), sources: ctx.sources };
}

/** A theme from someone's own agent: whatever it replied, JSON somewhere inside. */
export async function pastedTheme(reply: string, user: { id: string }) {
  const raw = asTheme(readReply(reply));
  if (!raw) throw createError({ statusCode: 400, statusMessage: "There's no theme in that. Paste the whole reply, including the code block." });
  return { ...(await finishTheme(raw, user)), sources: [] as string[] };
}

/** The last steps for any theme an AI made. */
export async function finishTheme(raw: Record<string, unknown>, user: { id: string }) {
  const { theme, missing } = await importAssets(sanitizeTheme(raw, DEFAULT_THEME), user);
  return { theme: sanitizeTheme(tidyTheme(theme)), missing };
}

/**
 * Copies the images and fonts a theme points at into our storage, so forms don't hotlink. Ones that
 * don't load are taken out and listed in `missing`.
 */
async function importAssets(theme: Theme, user: { id: string }): Promise<{ theme: Theme; missing: string[] }> {
  const cache = new Map<string, Promise<string>>();
  const missing: string[] = [];
  const fetchOne = async (url: string, isLogo: boolean): Promise<string> => {
    try {
      const { res, body } = await safeFetch(url, { timeoutMs: 30_000, maxBytes: 25 * 1024 * 1024 });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const mime = sniffMime(body, res.headers.get("content-type") ?? "");
      // SVGs can hold scripts, so we don't serve them ourselves; as an <img> elsewhere they're harmless.
      if (mime === "image/svg+xml") return url;
      if (!/^(image\/(png|jpeg|gif|webp)|font\/(woff2?|ttf|otf))$/.test(mime)) throw new Error("Not an image or font");
      let name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "asset");
      const sized = isLogo && /^image\/(png|webp)$/.test(mime) ? { data: await trimmed(body), mime: "image/png", ext: "png" } : await webSized(body, mime);
      if (sized.ext) name = name.replace(/\.[a-z0-9]+$/i, "") + `.${sized.ext}`;
      return fileUrl(await storeFile({ formId: null, kind: "asset", uploaderId: user.id, tokenHash: null, name, mime: sized.mime, data: sized.data }));
    } catch {
      missing.push(url);
      return "";
    }
  };
  const copy = (url: string, isLogo = false) => {
    if (!url.startsWith("https://")) return url;
    const key = `${isLogo} ${url}`;
    if (!cache.has(key)) cache.set(key, fetchOne(url, isLogo));
    return cache.get(key)!;
  };
  const { background, branding, typography } = theme;
  const [image, logo, cover, ...fonts] = await Promise.all([copy(background.image.url), copy(branding.logo, true), copy(branding.cover), ...typography.customFonts.map((f) => copy(f.url))]);
  background.image.url = image!;
  branding.logo = logo!;
  branding.cover = cover!;
  typography.customFonts = typography.customFonts.flatMap((f, i) => (fonts[i] ? [{ ...f, url: fonts[i] }] : []));
  return { theme, missing };
}

// ---------- AI form writer ----------

export async function writeForm(prompt: string, key: string) {
  return (await askJson({ key, system: FORM_RULES, parts: [{ type: "text", text: prompt.slice(0, 8000) }], schema: FORM_SCHEMA, name: "form", what: "AI" })) as AiForm;
}

/** A form from someone's own agent. */
export function pastedForm(reply: string): AiForm {
  const raw = readReply(reply);
  if (!Array.isArray(raw?.pages) || !raw.pages.length) throw createError({ statusCode: 400, statusMessage: "There's no form in that. Paste the whole reply, including the code block." });
  return raw as AiForm;
}
