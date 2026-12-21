// Sends a sample payload to one webhook so people can check their endpoint.
export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "webhook-test", 10, 60);
  const { url, secret } = await readBody<{ url?: string; secret?: string }>(event);
  if (!url || !/^https?:\/\//.test(url)) throw createError({ statusCode: 400, statusMessage: "Give a webhook URL" });
  const now = new Date();
  const payload = {
    event: "test",
    form: { id: form.id, slug: form.slug, title: form.title },
    response: { id: "00000000-0000-0000-0000-000000000000", status: "submitted", submittedAt: now, answers: { example: "This is a test delivery" } },
  };
  return await deliverWebhook(form, { url, secret }, "test", payload, null);
});
