// What the approval page shows.
export default defineEventHandler(async (event) => {
  await requireUser(event);
  rateLimit(event, "oauth-request", 60, 60);
  const r = await readAuthorize(getQuery(event));
  if (typeof r === "string") throw createError({ statusCode: 400, statusMessage: r });
  const { hostname, protocol } = new URL(r.redirectUri);
  return { name: r.client.name, host: hostname, local: protocol === "http:" };
});
