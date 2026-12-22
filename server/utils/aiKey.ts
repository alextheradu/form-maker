// Whose AI key pays for a request: everyone brings their own. The server's own key (AI_API_KEY) is
// only for admins who haven't added one.

import type { User } from "../db/schema";

export function aiKeyFor(user: User): string | null {
  if (user.aiKey) {
    try {
      return unseal(user.aiKey);
    } catch {
      // NUXT_APP_SECRET changed; they'll be asked for it again.
    }
  }
  return isAdmin(user) ? env.ai.apiKey || null : null;
}

export function requireAiKey(user: User): string {
  const key = aiKeyFor(user);
  if (!key) throw createError({ statusCode: 403, statusMessage: `Add your ${env.ai.name} key first` });
  return key;
}

/** Asks the provider for nothing: a bad key is refused before the empty request is, and no tokens are used. */
export async function checkAiKey(key: string): Promise<void> {
  const { provider, baseUrl, name } = env.ai;
  const res = await fetch(provider === "openai" ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(provider === "openai" ? { Authorization: `Bearer ${key}` } : { "x-api-key": key, "anthropic-version": "2023-06-01" }) },
    body: JSON.stringify({ messages: [] }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res || res.status >= 500) throw createError({ statusCode: 502, statusMessage: `Couldn't reach ${name} to check that key. Try again in a moment.` });
  if (res.status === 401 || res.status === 403) throw createError({ statusCode: 400, statusMessage: `${name} didn't accept that key` });
}
