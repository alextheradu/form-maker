// Forms nobody has answered are deleted; the rest are archived so responses survive (like cont.d).
// ?force=1 (owner only) deletes anyway, responses and uploads included.
import { and, count, eq, ne } from "drizzle-orm";
import { forms, responses } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, role } = await requireForm(event, "editor");
  const force = getQuery(event).force === "1";
  const [row] = await db.select({ n: count() }).from(responses).where(and(eq(responses.formId, form.id), ne(responses.status, "draft")));
  if ((row?.n ?? 0) > 0 && !force) {
    await db.update(forms).set({ status: "archived" }).where(eq(forms.id, form.id));
    return { ok: true, archived: true };
  }
  if (force && role !== "owner") throw createError({ statusCode: 403, statusMessage: "Only the owner can delete a form with responses" });
  await db.update(forms).set({ publishedVersionId: null }).where(eq(forms.id, form.id));
  await db.delete(responses).where(eq(responses.formId, form.id));
  await db.delete(forms).where(eq(forms.id, form.id));
  return { ok: true, deleted: true };
});
