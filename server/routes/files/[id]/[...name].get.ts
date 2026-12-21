// Serves uploads. Theme assets are public; answers only to the form's team and the person who uploaded them.
import { eq } from "drizzle-orm";
import { files, forms } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!isUuid(id)) throw createError({ statusCode: 404 });
  const [row] = await db.select().from(files).where(eq(files.id, id)).limit(1);
  if (!row) throw createError({ statusCode: 404 });

  if (row.kind === "answer") {
    const user = await getUser(event);
    let allowed = !!user && row.uploaderId === user.id;
    if (!allowed && user && row.formId) {
      const [form] = await db.select({ id: forms.id, ownerId: forms.ownerId }).from(forms).where(eq(forms.id, row.formId)).limit(1);
      allowed = !!form && atLeast(await formRole(user, form), "viewer");
    }
    if (!allowed) throw createError({ statusCode: 404 });
  }

  const data = await readFile(row);
  const inline = INLINE_TYPES.has(row.mime);
  setHeaders(event, {
    "content-type": inline ? row.mime : "application/octet-stream",
    "content-length": data.length,
    "content-disposition": `${inline && getQuery(event).download === undefined ? "inline" : "attachment"}; filename="${row.name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(row.name)}`,
    "x-content-type-options": "nosniff",
    // Browsers' PDF viewers don't run in a sandboxed document.
    "content-security-policy": row.mime === "application/pdf" ? "frame-ancestors *" : "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "cache-control": row.kind === "asset" ? "public, max-age=31536000, immutable" : "private, max-age=3600",
    ...(row.kind === "asset" ? { "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" } : {}),
  });
  return data;
});
