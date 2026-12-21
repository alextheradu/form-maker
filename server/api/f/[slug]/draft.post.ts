// Autosave of in-progress answers ("partial submissions"). Only for the published version.
import { and, eq } from "drizzle-orm";
import { responses } from "../../../db/schema";
import { pruneDraft } from "../../../../shared/forms/logic";

export default defineEventHandler(async (event) => {
  rateLimit(event, "draft", 120, 60);
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row?.version) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  if (!form.settings.saveDrafts) return { ok: false, reason: "drafts-off" };
  const user = await getUser(event);
  if (await gateFor(event, form, user)) throw createError({ statusCode: 403, statusMessage: "You can't fill this in right now" });
  const tokenHash = user ? null : tokenHashOf(event, form.id);
  if (!user && !tokenHash) return { ok: false, reason: "no-token" };

  const body = await readBody<{ answers?: unknown }>(event);
  const answers = pruneDraft(version.definition, body?.answers);
  const { draft } = await mine(form.id, user, tokenHash);
  if (draft) {
    await db.update(responses).set({ answers, versionId: version.id }).where(and(eq(responses.id, draft.id), eq(responses.status, "draft")));
    return { ok: true, id: draft.id };
  }
  const [created] = await db
    .insert(responses)
    .values({ formId: form.id, versionId: version.id, userId: user?.id ?? null, tokenHash, status: "draft", answers, meta: { startedAt: new Date().toISOString() } })
    .returning({ id: responses.id });
  return { ok: true, id: created!.id };
});
