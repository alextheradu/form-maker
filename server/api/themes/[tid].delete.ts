import { and, eq } from "drizzle-orm";
import { themes } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const id = getRouterParam(event, "tid");
  if (!isUuid(id)) throw createError({ statusCode: 404 });
  await db.delete(themes).where(and(eq(themes.id, id), eq(themes.ownerId, user.id)));
  return { ok: true };
});
