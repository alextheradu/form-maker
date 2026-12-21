
export default defineEventHandler(async (event) => {
  rateLimit(event, "unlock", 10, 60);
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { password } = await readBody<{ password?: string }>(event);
  if (!row.form.settings.passwordHash) return { ok: true };
  if (typeof password !== "string" || !(await verifyPassword(row.form.settings.passwordHash, password))) {
    throw createError({ statusCode: 403, statusMessage: "That password isn't right" });
  }
  unlockForm(event, row.form);
  return { ok: true };
});
