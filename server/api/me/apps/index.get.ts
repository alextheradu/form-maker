// AI apps this person connected.
import { desc, eq } from "drizzle-orm";
import { oauthGrants } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const apps = await db.select({ id: oauthGrants.id, name: oauthGrants.clientName, lastUsedAt: oauthGrants.lastUsedAt, createdAt: oauthGrants.createdAt }).from(oauthGrants).where(eq(oauthGrants.userId, user.id)).orderBy(desc(oauthGrants.createdAt)).limit(50);
  return { address: mcpUrl(), apps };
});
