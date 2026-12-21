// Small in-memory rate limiter per client and bucket. Good enough for one or a few replicas; it
// stops bursts and scripts, not a determined distributed attacker.

import type { H3Event } from "h3";

const hits = new Map<string, { n: number; reset: number }>();

/**
 * The client's address. Behind Orchard's ingress (Traefik) the last X-Forwarded-For entry is the one
 * the proxy saw; earlier entries are whatever the client claimed, so they're ignored.
 */
export function clientIp(event: H3Event) {
  const xff = getHeader(event, "x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || getRequestIP(event) || "unknown";
}

export function rateLimit(event: H3Event, bucket: string, max: number, windowSec: number) {
  const key = `${bucket}:${clientIp(event)}`;
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowSec * 1000 });
  } else if (++h.n > max) {
    setHeader(event, "retry-after", Math.ceil((h.reset - now) / 1000));
    throw createError({ statusCode: 429, statusMessage: "Slow down a little and try again in a moment" });
  }
  if (hits.size > 50_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}
