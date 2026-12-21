import { desc, eq } from "drizzle-orm";
import { themes } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  return await db.select().from(themes).where(eq(themes.ownerId, user.id)).orderBy(desc(themes.updatedAt)).limit(200);
});
