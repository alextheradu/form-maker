import { eq } from "drizzle-orm";
import { users } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  await db.update(users).set({ aiKey: "" }).where(eq(users.id, user.id));
  return { ok: true };
});
