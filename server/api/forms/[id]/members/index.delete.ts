import { and, eq } from "drizzle-orm";
import { formMembers } from "../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "viewer");
  const email = String(getQuery(event).email ?? "").toLowerCase();
  const role = await formRole(user, form);
  // Owners remove anyone; everyone else can only leave.
  if (role !== "owner" && email !== user.email?.toLowerCase()) throw createError({ statusCode: 403, statusMessage: "Only the owner can remove people" });
  await db.delete(formMembers).where(and(eq(formMembers.formId, form.id), eq(formMembers.email, email)));
  return { ok: true };
});
