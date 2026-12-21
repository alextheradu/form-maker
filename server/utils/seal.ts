// Encrypts integration credentials at rest with a key derived from NUXT_APP_SECRET.

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const key = () => Buffer.from(hkdfSync("sha256", process.env.NUXT_APP_SECRET || "formwork-dev-secret", "", "formwork:integrations", 32));

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  try {
    const d = createDecipheriv("aes-256-gcm", key(), iv!);
    d.setAuthTag(tag!);
    return Buffer.concat([d.update(body!), d.final()]).toString("utf8");
  } catch {
    throw new Error("The saved credentials can't be read anymore. Reconnect this integration.");
  }
}
