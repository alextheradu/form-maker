import { folders } from "../../db/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  rateLimit(event, "folder", 30, 60);
  const { name } = (await readBody<{ name?: string }>(event)) ?? {};
  const clean = typeof name === "string" ? name.trim().slice(0, 80) : "";
  if (!clean) throw createError({ statusCode: 400, statusMessage: "Name the folder" });
  const [folder] = await db.insert(folders).values({ ownerId: user.id, name: clean }).returning();
  return { id: folder!.id, name: folder!.name };
});
