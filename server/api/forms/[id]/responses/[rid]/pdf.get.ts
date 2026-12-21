import { eq } from "drizzle-orm";
import { formVersions } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  const r = await requireResponse(event, form);
  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, r.versionId)).limit(1);
  if (!version) throw createError({ statusCode: 404, statusMessage: "Version not found" });
  return sendPdf(event, version, r, { forTeam: true });
});
