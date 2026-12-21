// The respondent's own copy of what they sent, when the ending they reached offers one.
import { eq } from "drizzle-orm";
import { formVersions } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  rateLimit(event, "pdf", 10, 60);
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const user = await getUser(event);
  const { sent } = await mine(row.form.id, user, user ? null : tokenHashOf(event, row.form.id));
  const [version] = sent ? await db.select().from(formVersions).where(eq(formVersions.id, sent.versionId)).limit(1) : [];
  if (!sent || !version?.definition.endings?.find((e) => e.id === sent.meta.endingId)?.showPdf) throw createError({ statusCode: 404, statusMessage: "There's nothing to download" });
  return sendPdf(event, version, sent, { forTeam: false });
});
