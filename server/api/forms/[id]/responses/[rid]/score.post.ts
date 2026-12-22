// One score per reviewer, in half stars from 0.5 to 5 (0 clears it); scoring again replaces yours.
// With `fieldId`, rates one scored question and the server works out your overall from the weights.
// `blind` marks scores given in blind review, without the person's name on screen.
import { and, desc, eq } from "drizzle-orm";
import { formVersions, responseEvents, responses } from "../../../../../db/schema";
import { cleanParts, isHalfStar, overallScore, scoredFields, withScoring } from "../../../../../../shared/forms/scoring";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  const r = await requireResponse(event, form);
  if (r.status === "draft") throw createError({ statusCode: 409, statusMessage: "That response hasn't been sent yet" });
  if (r.userId === user.id && !form.settings.allowSelfDecide) throw createError({ statusCode: 403, statusMessage: "You can't score your own response" });
  const body = await readBody<{ score?: number; fieldId?: string; blind?: boolean }>(event);
  const value = Number(body?.score ?? 0);
  if (value !== 0 && !isHalfStar(value)) throw createError({ statusCode: 400, statusMessage: "Scores go from 0.5 to 5 in half steps" });
  const [version] = await db.select({ definition: formVersions.definition }).from(formVersions).where(eq(formVersions.id, r.versionId)).limit(1);
  const def = withScoring(version?.definition ?? form.definition, form.settings);
  if (body?.fieldId && !scoredFields(def).some((f) => f.id === body.fieldId)) throw createError({ statusCode: 400, statusMessage: "That question isn't scored" });
  if (!body?.fieldId && scoredFields(def).length) throw createError({ statusCode: 400, statusMessage: "This form scores each question; rate those instead" });
  // Read-modify-write under a row lock, so two quick ratings (or two tabs) can't overwrite each other.
  const { score, parts } = await db.transaction(async (tx) => {
    await tx.select({ id: responses.id }).from(responses).where(eq(responses.id, r.id)).for("update");
    const [mine] = await tx
      .select({ meta: responseEvents.meta })
      .from(responseEvents)
      .where(and(eq(responseEvents.responseId, r.id), eq(responseEvents.kind, "score"), eq(responseEvents.actorId, user.id)))
      .orderBy(desc(responseEvents.createdAt))
      .limit(1);
    let parts = cleanParts(def, (mine?.meta as { parts?: unknown } | undefined)?.parts ?? {});
    let score: number;
    if (body?.fieldId) {
      parts = { ...parts };
      if (value === 0) delete parts[body.fieldId];
      else parts[body.fieldId] = value;
      score = overallScore(def, parts) ?? 0;
    } else score = value;
    await tx.insert(responseEvents).values({ responseId: r.id, actorId: user.id, kind: "score", meta: { score, parts, blind: body?.blind === true } });
    return { score, parts };
  });
  if (score > 0) await markInReview(r, user.id);
  const reviewScore = await refreshReviewScore(form, r);
  return { ok: true, score, parts, reviewScore };
});
