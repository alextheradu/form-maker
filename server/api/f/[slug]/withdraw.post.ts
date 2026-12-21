import { and, eq, inArray } from "drizzle-orm";
import { responseEvents, responses } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row?.version) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  if (!form.settings.allowWithdraw) throw createError({ statusCode: 403, statusMessage: "This form doesn't allow withdrawing" });
  const user = await getUser(event);
  const tokenHash = user ? null : tokenHashOf(event, form.id);
  const { sent } = await mine(form.id, user, tokenHash);
  if (!sent || !["submitted", "needs_info"].includes(sent.status)) throw createError({ statusCode: 409, statusMessage: "There's nothing to withdraw" });
  const [updated] = await db
    .update(responses)
    .set({ status: "withdrawn" })
    .where(and(eq(responses.id, sent.id), inArray(responses.status, ["submitted", "needs_info"])))
    .returning();
  if (!updated) throw createError({ statusCode: 409, statusMessage: "It changed while you were looking. Reload and try again." });
  await db.insert(responseEvents).values({ responseId: sent.id, actorId: user?.id ?? null, kind: "status", meta: { from: sent.status, to: "withdrawn", by: "respondent" } });
  event.waitUntil(onWithdrawn(form, version, updated).catch((e) => console.error("[withdraw] webhooks", e)));
  return { ok: true };
});
