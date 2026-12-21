import { and, desc, eq, inArray } from "drizzle-orm";
import { formVersions, responseEvents, responses, type Form, type Response } from "../db/schema";
import { overallScore, type ScoreMeta, type ScoreParts } from "../../shared/forms/scoring";
import type { FormDefinition } from "../../shared/forms/types";

export async function requireResponse(event: Parameters<typeof getRouterParam>[0], form: Form): Promise<Response> {
  const rid = getRouterParam(event, "rid");
  if (!isUuid(rid)) throw createError({ statusCode: 404, statusMessage: "Response not found" });
  const [r] = await db.select().from(responses).where(and(eq(responses.id, rid), eq(responses.formId, form.id))).limit(1);
  if (!r) throw createError({ statusCode: 404, statusMessage: "Response not found" });
  return r;
}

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

/** Average of every reviewer's overall score, saved on the response for sorting. */
export async function refreshReviewScore(responseId: string) {
  const per = (await currentScores([responseId])).get(responseId);
  const scores = [...(per?.values() ?? [])].map((m) => m.score).filter((s): s is number => typeof s === "number" && s > 0);
  const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;
  await db.update(responses).set({ reviewScore: avg }).where(eq(responses.id, responseId));
  return avg;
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

export function scoreFromParts(def: FormDefinition, parts: ScoreParts) {
  return overallScore(def, parts);
}
