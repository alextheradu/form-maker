// When the form last changed, for an open editor to notice changes made elsewhere.
export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  return { updatedAt: form.updatedAt };
});
