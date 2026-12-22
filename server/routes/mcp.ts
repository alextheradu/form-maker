// Where AI apps connect. Everything needs a token from /oauth.
export default defineEventHandler(async (event) => {
  if (openToAll(event)) return null;
  const raw = /^Bearer (\S+)$/i.exec(getHeader(event, "authorization") ?? "")?.[1];
  const who = raw ? await userOfAccess(raw).catch(() => null) : null;
  if (!who) {
    setResponseStatus(event, 401);
    setHeader(event, "www-authenticate", `Bearer ${raw ? 'error="invalid_token", ' : ""}resource_metadata="${resourceMetadataUrl()}", scope="forms"`);
    return { error: raw ? "invalid_token" : "unauthorized", error_description: "Connect with your account first" };
  }
  rateLimit(event, `mcp:${who.user.id}`, 120, 60);
  return mcp.fetch(toWebRequest(event), { authInfo: { token: raw!, clientId: who.grant.clientId, scopes: ["forms"], extra: { user: who.user } } });
});
