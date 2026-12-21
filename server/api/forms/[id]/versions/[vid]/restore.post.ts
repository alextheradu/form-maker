// Copies an old version into the draft. Nothing goes live until it's published.
import { and, eq } from "drizzle-orm";
import { forms, formVersions } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const vid = getRouterParam(event, "vid");
  if (!isUuid(vid)) throw createError({ statusCode: 404, statusMessage: "Version not found" });
  const [v] = await db
    .select()
    .from(formVersions)
    .where(and(eq(formVersions.id, vid), eq(formVersions.formId, form.id)))
    .limit(1);
  if (!v) throw createError({ statusCode: 404, statusMessage: "Version not found" });
  const [updated] = await db
    .update(forms)
    .set({ definition: v.definition, theme: v.theme, title: v.title, description: v.description, dirty: v.id !== form.publishedVersionId })
    .where(eq(forms.id, form.id))
    .returning();
  return { ok: true, form: editorView(updated!) };
});
