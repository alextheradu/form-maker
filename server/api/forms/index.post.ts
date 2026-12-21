import { eq } from "drizzle-orm";
import { forms } from "../../db/schema";
import { sanitizeSettings } from "../../../shared/forms/logic";
import { fromTemplate } from "../../../shared/forms/templates";
import { presetTheme } from "../../../shared/theme/presets";

type Body = { template?: string; title?: string; description?: string; definition?: unknown; theme?: unknown; themePreset?: string; settings?: Record<string, unknown>; folderId?: string | null };

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  if (!canCreateForms(user)) throw createError({ statusCode: 403, statusMessage: "You can't create forms on this instance. Ask an admin to add you." });
  rateLimit(event, "create-form", 30, 60);
  const body = (await readBody<Body>(event)) ?? {};
  const seed = fromTemplate(body.template ?? "blank");
  const form = await createForm(user, {
    title: typeof body.title === "string" && body.title.trim() ? body.title : seed.title,
    description: typeof body.description === "string" ? body.description : seed.description,
    definition: body.definition ?? seed.definition,
    theme: body.theme ?? (body.themePreset ? presetTheme(body.themePreset) : undefined),
    settings: { ...seed.settings, ...(body.settings ? sanitizeSettings(body.settings) : {}), passwordHash: null },
  });
  if (body.folderId && (await ownFolder(user.id, body.folderId))) await db.update(forms).set({ folderId: body.folderId }).where(eq(forms.id, form.id));
  return { id: form.id, slug: form.slug };
});
