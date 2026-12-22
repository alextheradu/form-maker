// Starts Hack Club sign-in. ?next=/path to come back to; ?scopes=address,birthdate for forms that prefill those.
export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const next = safeNext(q.next);
  const extra = String(q.scopes ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => EXTRA_SCOPES.includes(s));

  if (env.devLogin) return sendRedirect(event, `/auth/dev?next=${encodeURIComponent(next)}`);
  if (!env.hca.clientId || !env.hca.clientSecret) {
    throw createError({ statusCode: 500, statusMessage: "Hack Club sign-in isn't set up: HCA_CLIENT_ID and HCA_CLIENT_SECRET are missing." });
  }

  const state = crypto.randomUUID();
  const secure = env.baseUrl.startsWith("https://");
  // base64url, because a cookie would otherwise escape every character of an address.
  setCookie(event, "fw_oauth", Buffer.from(JSON.stringify({ state, next })).toString("base64url"), { httpOnly: true, secure, sameSite: "lax", maxAge: 600, path: "/" });
  return sendRedirect(event, authorizeUrl(state, extra));
});
