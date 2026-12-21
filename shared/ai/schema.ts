// JSON schemas for what an AI should answer with, and reading the answer back out of its reply.

export type S = Record<string, unknown>;
export const str = (description?: string): S => ({ type: "string", ...(description ? { description } : {}) });
export const num = (description?: string): S => ({ type: "number", ...(description ? { description } : {}) });
export const int = (description?: string): S => ({ type: "integer", ...(description ? { description } : {}) });
export const bool = (description?: string): S => ({ type: "boolean", ...(description ? { description } : {}) });
export const en = (values: readonly string[], description?: string): S => ({ type: "string", enum: [...values], ...(description ? { description } : {}) });
export const arr = (items: S, description?: string): S => ({ type: "array", items, ...(description ? { description } : {}) });
export const obj = (properties: Record<string, S>, description?: string): S => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
  ...(description ? { description } : {}),
});

/** Finds the JSON object in a reply, whatever was written around it. Null if there isn't one. */
export function readReply(reply: string): Record<string, unknown> | null {
  const fenced = [...reply.matchAll(/```[a-z]*\s*\n([\s\S]*?)```/gi)].map((m) => m[1]!).sort((a, b) => b.length - a.length);
  const outermost = /\{[\s\S]*\}/.exec(reply)?.[0];
  for (const text of [reply, ...fenced, outermost]) {
    if (!text) continue;
    // Chat apps like to curl quotes, and models to leave a last comma.
    for (const attempt of [text, text.replace(/,(\s*[}\]])/g, "$1"), text.replace(/[\u201c\u201d]/g, '"').replace(/,(\s*[}\]])/g, "$1")]) {
      try {
        const value: unknown = JSON.parse(attempt);
        if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
      } catch {
        // Try the next one.
      }
    }
  }
  return null;
}
