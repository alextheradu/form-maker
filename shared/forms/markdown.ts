// Markdown-lite for labels, help text, rich text answers and endings: headings, **bold**, *italic*,
// ~~strike~~, `code`, [links](https://…), bare links, quotes, bullet and numbered lists. HTML is always
// escaped first, so whatever someone types can never inject markup. A backslash keeps a symbol as is.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Escaped symbols are swapped for private-use characters while the rest is parsed. */
const HOLD = 0xe000;
const hold = (s: string) => s.replace(/\\([\\`*~[\]_#>.+-])/g, (_, c: string) => String.fromCharCode(HOLD + c.charCodeAt(0)));
const release = (s: string, as = (c: string) => c) => s.replace(/[\ue000-\ue07f]/g, (c) => as(String.fromCharCode(c.charCodeAt(0) - HOLD)));

function inline(s: string) {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+(?:\*[^*]+\*[^*]*)*)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<s>$1</s>")
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|\/)[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
}

type Kind = "ul" | "ol" | "blockquote" | "p";

export function renderMarkdown(src: string | undefined | null): string {
  if (!src) return "";
  const out: string[] = [];
  let kind: Kind | null = null;
  let lines: string[] = [];
  const flush = () => {
    if (kind === "ul" || kind === "ol") out.push(`<${kind}>${lines.map((l) => `<li>${inline(l)}</li>`).join("")}</${kind}>`);
    else if (kind === "blockquote") out.push(`<blockquote>${lines.map(inline).join("<br>")}</blockquote>`);
    else if (kind === "p") out.push(`<p>${lines.map(inline).join("<br>")}</p>`);
    kind = null;
    lines = [];
  };
  const add = (k: Kind, text: string) => {
    if (kind !== k) flush();
    kind = k;
    lines.push(text);
  };
  for (const line of hold(esc(src).replace(/\r\n/g, "\n")).split("\n")) {
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    const bullet = /^\s*[-*] (.*)$/.exec(line);
    const numbered = /^\s*\d{1,3}\. (.*)$/.exec(line);
    const quote = /^&gt; ?(.*)$/.exec(line);
    if (heading) {
      flush();
      out.push(`<h${heading[1]!.length + 1}>${inline(heading[2]!)}</h${heading[1]!.length + 1}>`);
    } else if (bullet) add("ul", bullet[1]!);
    else if (numbered) add("ol", numbered[1]!);
    else if (quote) add("blockquote", quote[1]!);
    else if (!line.trim()) flush();
    else add("p", line);
  }
  flush();
  return release(out.join(""), esc);
}

/** Markdown-lite to plain text, for previews, exports and notifications. */
export function stripMarkdown(src: string | undefined | null): string {
  return release(
    hold(src ?? "")
      .replace(/^#{1,3} /gm, "")
      .replace(/^> ?/gm, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/~~([^~]+)~~/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"),
  );
}
