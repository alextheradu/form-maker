import { eq } from "drizzle-orm";
import { folders } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const folder = await ownFolder(user.id, getRouterParam(event, "fid"));
  if (!folder) throw createError({ statusCode: 404, statusMessage: "Folder not found" });
  const { name } = (await readBody<{ name?: string }>(event)) ?? {};
  const clean = typeof name === "string" ? name.trim().slice(0, 80) : "";
  if (!clean) throw createError({ statusCode: 400, statusMessage: "Name the folder" });
  await db.update(folders).set({ name: clean }).where(eq(folders.id, folder.id));
  return { id: folder.id, name: clean };
});
