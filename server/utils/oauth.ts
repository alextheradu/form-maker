// Signing AI apps in. Formwork is its own OAuth 2.1 server for /mcp: an app identifies itself with
// a metadata document it hosts (or registers itself first), the person approves it, and it gets a
// short access token plus a refresh token that changes with every use.
// Spec: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, inArray, lt, notInArray, or } from "drizzle-orm";
import type { H3Event } from "h3";
import { oauthClients, oauthCodes, oauthGrants, users, type OauthGrant, type User } from "../db/schema";

export const mcpUrl = () => `${env.baseUrl}/mcp`;
export const resourceMetadataUrl = () => `${env.baseUrl}/.well-known/oauth-protected-resource/mcp`;
const SCOPE = "forms";
const ACCESS_SECONDS = 3600;
const REFRESH_DAYS = 60;
/** A refresh whose answer got lost may be repeated for this long. */
const REPEAT_MS = 60_000;

export const resourceMetadata = () => ({ resource: mcpUrl(), authorization_servers: [env.baseUrl], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: env.appName });
export const serverMetadata = () => ({
  issuer: env.baseUrl,
  authorization_endpoint: `${env.baseUrl}/oauth/authorize`,
  token_endpoint: `${env.baseUrl}/oauth/token`,
  registration_endpoint: `${env.baseUrl}/oauth/register`,
  revocation_endpoint: `${env.baseUrl}/oauth/revoke`,
  scopes_supported: [SCOPE, "offline_access"],
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  token_endpoint_auth_methods_supported: ["none"],
  revocation_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
  client_id_metadata_document_supported: true,
  // Lets apps check the answer came from here. ChatGPT needs it to use one fixed return address.
  authorization_response_iss_parameter_supported: true,
});

const hash = (s: string) => createHash("sha256").update(s).digest("base64url");
const token = () => randomBytes(32).toString("base64url");

// ---------- apps ----------

export type OauthClient = { id: string; name: string; redirectUris: string[] };

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/;
/** Where an app may send people back to: https, or a program on their own computer. */
export function cleanRedirect(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  try {
    const u = new URL(raw);
    if (u.hash || u.username || u.password) return null;
    return u.protocol === "https:" || (u.protocol === "http:" && LOOPBACK.test(u.hostname)) ? raw : null;
  } catch {
    return null;
  }
}
const cleanClient = (id: string, raw: { client_name?: unknown; redirect_uris?: unknown }): OauthClient | null => {
  const redirectUris = (Array.isArray(raw.redirect_uris) ? raw.redirect_uris : []).slice(0, 20).flatMap((u) => cleanRedirect(u) ?? []);
  if (!redirectUris.length) return null;
  // Names are shown to people deciding whether to trust an app: no line breaks or invisible characters.
  const name = typeof raw.client_name === "string" ? raw.client_name.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 80) : "";
  return { id, name: name || new URL(redirectUris[0]!).hostname, redirectUris };
};

const documents = new Map<string, { at: number; client: OauthClient }>();
async function clientFromDocument(id: string): Promise<OauthClient | null> {
  const kept = documents.get(id);
  if (kept && Date.now() - kept.at < 10 * 60_000) return kept.client;
  try {
    const { res, body } = await safeFetch(id, { timeoutMs: 5000, maxBytes: 20_000, maxRedirects: 0, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const doc = JSON.parse(body.toString("utf8")) as { client_id?: unknown; client_name?: unknown; redirect_uris?: unknown };
    const client = doc.client_id === id ? cleanClient(id, doc) : null;
    if (documents.size > 200) documents.clear();
    if (client) documents.set(id, { at: Date.now(), client });
    return client;
  } catch {
    return null;
  }
}
export async function findClient(id: unknown): Promise<OauthClient | null> {
  if (typeof id !== "string" || !id || id.length > 500) return null;
  if (id.startsWith("https://")) return URL.canParse(id) && new URL(id).pathname !== "/" ? clientFromDocument(id) : null;
  const [row] = await db.select().from(oauthClients).where(eq(oauthClients.id, id)).limit(1);
  return row ? { id: row.id, name: row.name, redirectUris: row.redirectUris } : null;
}
export async function registerClient(raw: Record<string, unknown>): Promise<OauthClient | null> {
  const client = cleanClient(`app_${token()}`, raw);
  if (!client) return null;
  // Apps register each time someone starts connecting; ones nobody approved are cleared out.
  const used = db.select({ id: oauthGrants.clientId }).from(oauthGrants);
  await db.delete(oauthClients).where(and(lt(oauthClients.createdAt, new Date(Date.now() - 86_400_000)), notInArray(oauthClients.id, used)));
  await db.insert(oauthClients).values(client);
  return client;
}
const sameRedirect = (registered: string, given: string) => {
  if (registered === given) return true;
  const [a, b] = [new URL(registered), new URL(given)];
  // Programs on someone's computer listen on whatever port is free.
  return a.protocol === "http:" && LOOPBACK.test(a.hostname) && a.hostname === b.hostname && b.protocol === "http:" && a.pathname === b.pathname && a.search === b.search;
};

// ---------- approving ----------

export type AuthorizeQuery = Record<string, unknown>;
type Request = { client: OauthClient; redirectUri: string; challenge: string; state: string | null };
/** Checks what an app asked for. A string is why it can't go ahead, for the person to read. */
export async function readAuthorize(q: AuthorizeQuery): Promise<Request | string> {
  const client = await findClient(q.client_id);
  if (!client) return "We couldn't verify the app that sent you here.";
  const redirectUri = cleanRedirect(q.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : null));
  if (!redirectUri || !client.redirectUris.some((r) => sameRedirect(r, redirectUri))) return "The app asked to send you somewhere it hasn't registered.";
  if (q.response_type !== "code") return "The app asked for a kind of sign-in that isn't supported.";
  if (q.code_challenge_method !== "S256" || typeof q.code_challenge !== "string" || !/^[\w-]{43}$/.test(q.code_challenge)) return "The app didn't start a secure sign-in.";
  if (!forUs(q.resource)) return "The app asked for access to something else.";
  if (q.state !== undefined && typeof q.state !== "string") return "The app sent a request we can't read.";
  return { client, redirectUri, challenge: q.code_challenge, state: q.state ?? null };
}
const forUs = (resource: unknown) => resource === undefined || (typeof resource === "string" && [mcpUrl(), env.baseUrl].includes(resource.replace(/\/$/, "")));

function answer(r: Request, params: Record<string, string>) {
  const url = new URL(r.redirectUri);
  for (const [k, v] of Object.entries({ ...params, ...(r.state === null ? {} : { state: r.state }), iss: env.baseUrl })) url.searchParams.set(k, v);
  return url.toString();
}
export const denied = (r: Request) => answer(r, { error: "access_denied", error_description: "They said no" });
export async function approved(r: Request, user: User) {
  const code = token();
  await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, new Date()));
  await db.insert(oauthCodes).values({ hash: hash(code), clientId: r.client.id, clientName: r.client.name, userId: user.id, redirectUri: r.redirectUri, challenge: r.challenge, expiresAt: new Date(Date.now() + 5 * 60_000) });
  return answer(r, { code });
}

// ---------- tokens ----------

const signature = (body: string) => createHmac("sha256", process.env.NUXT_APP_SECRET || "formwork-dev-secret").update(`mcp-access:${body}`).digest();
/** Good for an hour, or until the app is disconnected: the grant is looked up on every use. */
function accessToken(grantId: string) {
  const body = Buffer.from(JSON.stringify({ g: grantId, aud: mcpUrl(), exp: Math.floor(Date.now() / 1000) + ACCESS_SECONDS })).toString("base64url");
  return `fwa_${body}.${signature(body).toString("base64url")}`;
}
export async function userOfAccess(raw: string): Promise<{ user: User; grant: OauthGrant } | null> {
  const [body, sig] = raw.replace(/^fwa_/, "").split(".");
  if (!raw.startsWith("fwa_") || !body || !sig) return null;
  const [mine, theirs] = [signature(body), Buffer.from(sig, "base64url")];
  if (mine.length !== theirs.length || !timingSafeEqual(mine, theirs)) return null;
  const { g, aud, exp } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { g: string; aud: string; exp: number };
  if (aud !== mcpUrl() || exp * 1000 < Date.now()) return null;
  const [row] = await db.select({ grant: oauthGrants, user: users }).from(oauthGrants).innerJoin(users, eq(users.id, oauthGrants.userId)).where(eq(oauthGrants.id, g)).limit(1);
  if (!row) return null;
  if (!row.grant.lastUsedAt || Date.now() - row.grant.lastUsedAt.getTime() > 60_000) await db.update(oauthGrants).set({ lastUsedAt: new Date() }).where(eq(oauthGrants.id, g));
  return row;
}

type Tokens = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };
const tokens = (grantId: string, refresh: string): Tokens => ({ access_token: accessToken(grantId), token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: refresh, scope: SCOPE });
const expiry = () => new Date(Date.now() + REFRESH_DAYS * 86_400_000);
export class OauthError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function exchange(form: Record<string, unknown>): Promise<Tokens> {
  if (!forUs(form.resource)) throw new OauthError("invalid_target", "That resource isn't served here");
  if (form.grant_type === "authorization_code") {
    // Deleting it is what makes a code work once.
    const [code] = typeof form.code === "string" ? await db.delete(oauthCodes).where(eq(oauthCodes.hash, hash(form.code))).returning() : [];
    if (!code || code.expiresAt < new Date() || code.clientId !== form.client_id) throw new OauthError("invalid_grant", "That code isn't valid anymore");
    if (form.redirect_uri !== undefined && form.redirect_uri !== code.redirectUri) throw new OauthError("invalid_grant", "The redirect address changed");
    if (typeof form.code_verifier !== "string" || hash(form.code_verifier) !== code.challenge) throw new OauthError("invalid_grant", "The code verifier doesn't match");
    const refresh = `fwr_${token()}`;
    const [grant] = await db.insert(oauthGrants).values({ userId: code.userId, clientId: code.clientId, clientName: code.clientName, refreshHash: hash(refresh), refreshedAt: new Date(), expiresAt: expiry() }).returning();
    return tokens(grant!.id, refresh);
  }
  if (form.grant_type === "refresh_token") {
    const given = typeof form.refresh_token === "string" ? hash(form.refresh_token) : "";
    return db.transaction(async (tx) => {
      const [grant] = await tx
        .select()
        .from(oauthGrants)
        .where(and(or(eq(oauthGrants.refreshHash, given), eq(oauthGrants.previousHash, given)), gt(oauthGrants.expiresAt, new Date())))
        .for("update")
        .limit(1);
      if (!grant || grant.clientId !== form.client_id) throw new OauthError("invalid_grant", "Connect again");
      if (grant.previousHash === given && Date.now() - grant.refreshedAt.getTime() > REPEAT_MS) {
        // An old token coming back later means someone has a copy. Cut both off.
        return { stolen: grant.id };
      }
      const refresh = `fwr_${token()}`;
      await tx.update(oauthGrants).set({ refreshHash: hash(refresh), previousHash: given, refreshedAt: new Date(), expiresAt: expiry() }).where(eq(oauthGrants.id, grant.id));
      return tokens(grant.id, refresh);
    }).then(async (r) => {
      if (!("stolen" in r)) return r;
      await db.delete(oauthGrants).where(eq(oauthGrants.id, r.stolen));
      throw new OauthError("invalid_grant", "Connect again");
    });
  }
  throw new OauthError("unsupported_grant_type", "Use authorization_code or refresh_token");
}
export async function revoke(raw: unknown) {
  if (typeof raw !== "string") return;
  const access = raw.startsWith("fwa_") ? await userOfAccess(raw).catch(() => null) : null;
  await db.delete(oauthGrants).where(access ? eq(oauthGrants.id, access.grant.id) : inArray(oauthGrants.refreshHash, [hash(raw)]));
}

/** Apps in a browser (like the MCP inspector) call these from elsewhere. No cookies are involved. */
export function openToAll(event: H3Event) {
  setHeaders(event, { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name, last-event-id", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS", "access-control-expose-headers": "www-authenticate, mcp-session-id" });
  if (event.method !== "OPTIONS") return false;
  setResponseStatus(event, 204);
  return true;
}
