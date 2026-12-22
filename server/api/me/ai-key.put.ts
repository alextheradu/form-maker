import { eq } from "drizzle-orm";
import { users } from "../../db/schema";

/** Saves someone's own AI key, or with `skip` just remembers that they were asked. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  rateLimit(event, "ai-key", 10, 600);
  const body = (await readBody<{ key?: string; skip?: boolean }>(event)) ?? {};
  if (body.skip) {
    if (user.aiKey === null) await db.update(users).set({ aiKey: "" }).where(eq(users.id, user.id));
    return { ok: true };
  }
  const key = typeof body.key === "string" ? body.key.trim() : "";
  if (!/^[\x21-\x7e]{10,300}$/.test(key)) throw createError({ statusCode: 400, statusMessage: "That doesn't look like a key" });
  await checkAiKey(key);
  await db.update(users).set({ aiKey: seal(key) }).where(eq(users.id, user.id));
  return { ok: true };
});
