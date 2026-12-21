import { eq } from "drizzle-orm";
import { forms } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const { password } = await readBody<{ password?: string | null }>(event);
  const passwordHash = typeof password === "string" && password.length ? await hashPassword(password.slice(0, 200)) : null;
  await db.update(forms).set({ settings: { ...form.settings, passwordHash } }).where(eq(forms.id, form.id));
  return { ok: true, hasPassword: !!passwordHash };
});
