export default defineEventHandler(async (event) => {
  if (openToAll(event)) return null;
  assertMethod(event, "POST");
  setHeaders(event, { "cache-control": "no-store", pragma: "no-cache" });
  try {
    rateLimit(event, "oauth-token", 300, 60);
    // Form encoded, which readBody also understands.
    return await exchange((await readBody<Record<string, unknown>>(event)) ?? {});
  } catch (e) {
    if (!(e instanceof OauthError)) throw e;
    setResponseStatus(event, 400);
    return { error: e.code, error_description: e.message };
  }
});
