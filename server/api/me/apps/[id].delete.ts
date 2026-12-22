import { and, eq } from "drizzle-orm";
import { oauthGrants } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const id = getRouterParam(event, "id");
  if (isUuid(id)) await db.delete(oauthGrants).where(and(eq(oauthGrants.id, id), eq(oauthGrants.userId, user.id)));
  return { ok: true };
});
