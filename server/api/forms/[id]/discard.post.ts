// Throws away unpublished edits: the draft goes back to the published version.
import { eq } from "drizzle-orm";
import { forms, formVersions } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  if (!form.publishedVersionId) throw createError({ statusCode: 409, statusMessage: "Nothing published to go back to" });
  const [v] = await db.select().from(formVersions).where(eq(formVersions.id, form.publishedVersionId)).limit(1);
  if (!v) throw createError({ statusCode: 404, statusMessage: "Published version missing" });
  const [updated] = await db
    .update(forms)
    .set({ definition: v.definition, theme: v.theme, title: v.title, description: v.description, dirty: false })
    .where(eq(forms.id, form.id))
    .returning();
  return { ok: true, form: editorView(updated!) };
});
