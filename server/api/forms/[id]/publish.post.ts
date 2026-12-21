export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "editor");
  const { form: updated, version } = await publishForm(form, user);
  return { ok: true, form: editorView(updated), version: { id: version.id, version: version.version, publishedAt: version.publishedAt } };
});
