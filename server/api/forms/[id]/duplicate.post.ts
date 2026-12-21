export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "editor");
  if (!canCreateForms(user)) throw createError({ statusCode: 403, statusMessage: "You can't create forms on this instance" });
  const copy = await createForm(user, {
    title: `${form.title} (copy)`,
    description: form.description ?? undefined,
    definition: form.definition,
    theme: form.theme,
    settings: { ...form.settings, passwordHash: null, webhooks: [] },
  });
  return { id: copy.id, slug: copy.slug };
});
