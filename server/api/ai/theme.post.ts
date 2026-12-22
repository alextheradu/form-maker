import type { ThemeRequest } from "../../utils/ai";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  if (!canCreateForms(user)) throw createError({ statusCode: 403, statusMessage: "You can't use the designer on this instance" });
  rateLimit(event, "ai", 30, 600);
  const body = (await readBody<ThemeRequest & { reply?: string }>(event)) ?? {};
  if (typeof body.reply === "string") return pastedTheme(body.reply.slice(0, 200_000), user);
  const key = requireAiKey(user);
  try {
    return await designTheme(body, user, key);
  } catch (e: unknown) {
    const err = e as { statusCode?: number; status?: number; message?: string };
    if (err.statusCode) throw e;
    console.error("[ai] theme failed:", err.message);
    throw createError({ statusCode: 502, statusMessage: `The designer hit a problem: ${err.status === 429 ? "too many requests, try again in a minute" : (err.message ?? "unknown error").slice(0, 200)}` });
  }
});
