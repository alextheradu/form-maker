// Writes a whole form from a description, then creates it.
import { fromPlain } from "../../../shared/ai/convert";
import { DEFAULT_SETTINGS } from "../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  if (!canCreateForms(user)) throw createError({ statusCode: 403, statusMessage: "You can't create forms on this instance" });
  rateLimit(event, "ai", 12, 600);
  const { prompt, reply, theme } = (await readBody<{ prompt?: string; reply?: string; theme?: unknown }>(event)) ?? {};
  if (!prompt?.trim() && typeof reply !== "string") throw createError({ statusCode: 400, statusMessage: "Describe the form you want" });
  let out;
  try {
    out = typeof reply === "string" ? pastedForm(reply.slice(0, 200_000)) : await writeForm(prompt!, requireAiKey(user));
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    if (err.statusCode) throw e;
    console.error("[ai] form failed:", err.message);
    throw createError({ statusCode: 502, statusMessage: `The AI hit a problem: ${(err.message ?? "unknown").slice(0, 200)}` });
  }

  const form = await createForm(user, {
    title: String(out.title || "Untitled form"),
    description: typeof out.description === "string" ? out.description : undefined,
    definition: fromPlain(out),
    theme,
    settings: { ...DEFAULT_SETTINGS, access: out.signIn ? "signed_in" : "public", reviewable: !!out.reviewable, oneResponse: !!out.reviewable, allowEdits: !!out.reviewable },
  });
  return { id: form.id, slug: form.slug };
});
