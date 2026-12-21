import { eq } from "drizzle-orm";
import { forms } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const { status } = await readBody<{ status?: string }>(event);
  if (status !== "open" && status !== "closed" && status !== "archived") throw createError({ statusCode: 400, statusMessage: "Pick open, closed or archived" });
  if (status === "open" && !form.publishedVersionId) throw createError({ statusCode: 409, statusMessage: "Publish it first" });
  const [updated] = await db.update(forms).set({ status }).where(eq(forms.id, form.id)).returning();
  return { ok: true, form: editorView(updated!) };
});
