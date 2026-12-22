// Outbound requests to URLs someone typed (webhooks, websites for the AI designer) must not reach
// the cluster's private network. Resolve first, refuse private addresses, and never follow redirects
// blindly.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function privateV4(ip: string) {
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}
function privateV6(ip: string) {
  const v = ip.toLowerCase();
  if (v === "::" || v === "::1") return true;
  if (v.startsWith("::ffff:")) return privateV4(v.slice(7));
  return v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("ff");
}
export const isPrivateIp = (ip: string) => (isIP(ip) === 4 ? privateV4(ip) : privateV6(ip));

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Not a valid URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http and https links work");
  if (url.username || url.password) throw new Error("Links with passwords aren't allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal|.*\.cluster\.local|.*\.svc)$/i.test(host)) throw new Error("That address is private");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error("Couldn't find that host");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new Error("That address is private");
  return url;
}

/** fetch() that checks every hop is public, follows at most 3 redirects, and gives up after `timeoutMs`. */
export async function safeFetch(raw: string, init: RequestInit & { timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {}): Promise<{ res: Response; body: Buffer }> {
  let url = raw;
  for (let hop = 0; hop <= (init.maxRedirects ?? 3); hop++) {
    await assertPublicUrl(url);
    const res = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(init.timeoutMs ?? 10_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    const max = init.maxBytes ?? 5 * 1024 * 1024;
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) {
          await reader.cancel().catch(() => {});
          break;
        }
        chunks.push(value);
      }
    }
    return { res, body: Buffer.concat(chunks) };
  }
  throw new Error("Too many redirects");
}
