// Turns the rich text editor's document into the markdown the rest of the app reads.
import type { JSONContent } from "@tiptap/core";

const escape = (s: string) => s.replace(/[\\`*~[\]_]/g, "\\$&");
/** A line that would otherwise read as a heading, quote or list. */
const guard = (line: string) => line.replace(/^(\s*)([#>+-])(?=\s)/, "$1\\$2").replace(/^(\s*\d{1,3})\.(?=\s)/, "$1\\.");

function inline(nodes: JSONContent[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "\n";
      const text = n.text ?? "";
      const marks = new Map((n.marks ?? []).map((m) => [m.type, m]));
      if (marks.has("code")) return `\`${text.replace(/`/g, "'")}\``;
      // Symbols have to touch the words they style, so spaces go outside.
      const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
      if (!core) return text;
      let out = escape(core);
      if (marks.has("italic")) out = `*${out}*`;
      if (marks.has("bold")) out = `**${out}**`;
      if (marks.has("strike")) out = `~~${out}~~`;
      const href = marks.get("link")?.attrs?.href;
      if (href) out = `[${out}](${href})`;
      return before + out + after;
    })
    .join("");
}

function blocks(nodes: JSONContent[] = []): string[] {
  return nodes.flatMap((n): string[] => {
    switch (n.type) {
      case "heading":
        return [`${"#".repeat(Math.min(3, n.attrs?.level ?? 2))} ${inline(n.content)}`];
      case "bulletList":
      case "orderedList":
        return [(n.content ?? []).map((item, i) => `${n.type === "bulletList" ? "-" : `${i + 1}.`} ${blocks(item.content).join(" ").replace(/\n/g, " ")}`).join("\n")];
      case "blockquote":
        return [blocks(n.content).join("\n").split("\n").map((l) => `> ${l}`).join("\n")];
      case "paragraph":
        return [inline(n.content).split("\n").map(guard).join("\n")];
      default:
        return blocks(n.content);
    }
  });
}

export const toMarkdown = (doc: JSONContent) => blocks(doc.content).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
