import { and, desc, eq, inArray } from "drizzle-orm";
import { formVersions, responseEvents, responses, type Form, type Response } from "../db/schema";
import { combineScores, withScoring, type ScoreMeta } from "../../shared/forms/scoring";
import type { FormDefinition } from "../../shared/forms/types";

export async function requireResponse(event: Parameters<typeof getRouterParam>[0], form: Form): Promise<Response> {
  const rid = getRouterParam(event, "rid");
  if (!isUuid(rid)) throw createError({ statusCode: 404, statusMessage: "Response not found" });
  const [r] = await db.select().from(responses).where(and(eq(responses.id, rid), eq(responses.formId, form.id))).limit(1);
  if (!r) throw createError({ statusCode: 404, statusMessage: "Response not found" });
  return r;
}

/** The form's calculated values, as they're kept on a response. */
export const savedVariables = (vars: Record<string, unknown>) => Object.fromEntries(Object.entries(vars).filter(([, v]) => typeof v === "number" || typeof v === "string")) as Record<string, number | string>;

export async function versionDef(versionId: string): Promise<FormDefinition> {
  const [v] = await db.select({ definition: formVersions.definition }).from(formVersions).where(eq(formVersions.id, versionId)).limit(1);
  return v?.definition ?? { pages: [] };
}

/** Each reviewer's current score (their latest score event). */
export async function currentScores(responseIds: string[]): Promise<Map<string, Map<string, ScoreMeta & { at: Date }>>> {
  const out = new Map<string, Map<string, ScoreMeta & { at: Date }>>();
  if (!responseIds.length) return out;
  const rows = await db
    .select({ responseId: responseEvents.responseId, actorId: responseEvents.actorId, meta: responseEvents.meta, createdAt: responseEvents.createdAt })
    .from(responseEvents)
    .where(and(inArray(responseEvents.responseId, responseIds), eq(responseEvents.kind, "score")))
    .orderBy(desc(responseEvents.createdAt));
  for (const r of rows) {
    if (!r.actorId) continue;
    const per = out.get(r.responseId) ?? new Map();
    if (!per.has(r.actorId)) per.set(r.actorId, { ...(r.meta as ScoreMeta), at: r.createdAt });
    out.set(r.responseId, per);
  }
  return out;
}

/** Everyone's scores together, saved on the response for sorting. */
export async function refreshReviewScore(form: Form, r: Pick<Response, "id" | "versionId">) {
  const per = (await currentScores([r.id])).get(r.id);
  const { total } = combineScores(withScoring(await versionDef(r.versionId), form.settings), [...(per?.values() ?? [])]);
  await db.update(responses).set({ reviewScore: total }).where(eq(responses.id, r.id));
  return total;
}

/** Works every total out again, after the choice of what's scored changed. */
export async function rescore(form: Form) {
  const rows = await db.select({ id: responses.id, versionId: responses.versionId, reviewScore: responses.reviewScore }).from(responses).where(eq(responses.formId, form.id));
  const scores = await currentScores(rows.map((r) => r.id));
  const defs = new Map<string, FormDefinition>();
  for (const r of rows) {
    const per = scores.get(r.id);
    if (!per && r.reviewScore === null) continue;
    if (!defs.has(r.versionId)) defs.set(r.versionId, withScoring(await versionDef(r.versionId), form.settings));
    const { total } = combineScores(defs.get(r.versionId)!, [...(per?.values() ?? [])]);
    if (total !== r.reviewScore) await db.update(responses).set({ reviewScore: total }).where(eq(responses.id, r.id));
  }
}

/** The first score on a new response moves it to In review, so the list shows someone has looked. */
export async function markInReview(r: Pick<Response, "id" | "status" | "assigneeId">, actorId: string) {
  if (r.status !== "submitted") return;
  const [moved] = await db
    .update(responses)
    .set({ status: "in_review", assigneeId: r.assigneeId ?? actorId })
    .where(and(eq(responses.id, r.id), eq(responses.status, "submitted")))
    .returning({ id: responses.id });
  if (moved) await db.insert(responseEvents).values({ responseId: r.id, actorId, kind: "status", meta: { from: "submitted", to: "in_review" } });
}
