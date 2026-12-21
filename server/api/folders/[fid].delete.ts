// Deletes the folder only: its forms move back to "All forms" (forms.folder_id is set to null).
import { eq } from "drizzle-orm";
import { folders } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const folder = await ownFolder(user.id, getRouterParam(event, "fid"));
  if (!folder) throw createError({ statusCode: 404, statusMessage: "Folder not found" });
  await db.delete(folders).where(eq(folders.id, folder.id));
  return { ok: true };
});
