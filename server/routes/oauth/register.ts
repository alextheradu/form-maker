// Apps without a metadata document of their own introduce themselves here (RFC 7591).
export default defineEventHandler(async (event) => {
  if (openToAll(event)) return null;
  assertMethod(event, "POST");
  rateLimit(event, "oauth-register", 60, 3600);
  const body = await readBody<Record<string, unknown>>(event).catch(() => null);
  const client = body && typeof body === "object" ? await registerClient(body) : null;
  setHeader(event, "cache-control", "no-store");
  if (!client) {
    setResponseStatus(event, 400);
    return { error: "invalid_redirect_uri", error_description: "Give at least one redirect_uris entry that is https, or http on localhost" };
  }
  setResponseStatus(event, 201);
  return { client_id: client.id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: client.name, redirect_uris: client.redirectUris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "forms" };
});
