// The answer from the approval page. Gives back where to send the browser next.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  rateLimit(event, "oauth-decide", 30, 60);
  const { allow, query } = (await readBody<{ allow?: boolean; query?: Record<string, unknown> }>(event)) ?? {};
  const r = await readAuthorize(query ?? {});
  if (typeof r === "string") throw createError({ statusCode: 400, statusMessage: r });
  return { url: allow === true ? await approved(r, user) : denied(r) };
});
