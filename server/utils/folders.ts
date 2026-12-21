import { and, eq } from "drizzle-orm";
import { folders } from "../db/schema";

export async function ownFolder(userId: string, id: unknown) {
  if (!isUuid(id)) return null;
  const [f] = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, id), eq(folders.ownerId, userId)))
    .limit(1);
  return f ?? null;
}
