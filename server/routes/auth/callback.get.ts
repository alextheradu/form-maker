export default defineEventHandler(async (event) => {
  const { code, state, error } = getQuery(event);
  let saved: { state?: string; next?: string } = {};
  try {
    saved = JSON.parse(Buffer.from(getCookie(event, "fw_oauth") ?? "", "base64url").toString("utf8") || "{}");
  } catch {
    saved = {};
  }
  deleteCookie(event, "fw_oauth", { path: "/" });
  const next = safeNext(saved.next);

  if (error || !code || !state) return sendRedirect(event, `/login?error=${encodeURIComponent("Sign-in was cancelled.")}&next=${encodeURIComponent(next)}`);
  if (!saved.state || state !== saved.state) {
    return sendRedirect(event, `/login?error=${encodeURIComponent("That sign-in link expired. Try again.")}&next=${encodeURIComponent(next)}`);
  }

  try {
    const tokens = await exchangeCode(String(code));
    const me = await fetchIdentity(tokens.access_token);
    const scopes = me.scopes ?? tokens.scope?.split(" ") ?? [];
    const user = await upsertUser(me.identity, scopes);
    await startSession(event, user);
    await linkPendingMemberships(user);
    return sendRedirect(event, next);
  } catch (e) {
    console.error("[auth] Hack Club sign-in failed:", e instanceof Error ? e.message : e);
    return sendRedirect(event, `/login?error=${encodeURIComponent("Hack Club sign-in failed. Try again in a minute.")}&next=${encodeURIComponent(next)}`);
  }
});
