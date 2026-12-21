// Hand the form to someone else. The old owner stays on as an editor.
import { eq } from "drizzle-orm";
import { formMembers, forms, users } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "owner");
  const { email } = await readBody<{ email?: string }>(event);
  const [to] = await db.select().from(users).where(eq(users.email, String(email ?? "").trim().toLowerCase())).limit(1);
  if (!to) throw createError({ statusCode: 404, statusMessage: "They need to sign in here once first" });
  await db.update(forms).set({ ownerId: to.id, folderId: null }).where(eq(forms.id, form.id));
  if (form.ownerId && user.email) {
    await db
      .insert(formMembers)
      .values({ formId: form.id, email: user.email.toLowerCase(), userId: user.id, role: "editor", addedBy: to.id })
      .onConflictDoUpdate({ target: [formMembers.formId, formMembers.email], set: { role: "editor" } });
  }
  return { ok: true };
});
