// Everyone who's been scored, best first.
import { and, eq, notInArray } from "drizzle-orm";
import { responses } from "../../../db/schema";
import { STATUS_LABEL } from "../../../../shared/forms/types";
import { combineScores, reviewDone, scoredFields, weightOf, withScoring } from "../../../../shared/forms/scoring";

export default defineEventHandler(async (event) => {
  const { form, user, role } = await requireForm(event, "viewer");
  const rows = await db
    .select({ id: responses.id, versionId: responses.versionId, userId: responses.userId, answers: responses.answers, snapshot: responses.snapshot, status: responses.status, submittedAt: responses.submittedAt })
    .from(responses)
    .where(and(eq(responses.formId, form.id), notInArray(responses.status, ["draft", "withdrawn"])))
    .limit(5000);
  const scores = await currentScores(rows.map((r) => r.id));
  const defs = new Map(await Promise.all([...new Set(rows.map((r) => r.versionId))].map(async (v) => [v, withScoring(await versionDef(v), form.settings)] as const)));
  // The current wording first; a rated question that was since removed keeps its column.
  const questions = new Map([withScoring(form.definition, form.settings), ...defs.values()].flatMap(scoredFields).reverse().map((f) => [f.id, f]));

  const people = rows.map((r) => {
    const def = defs.get(r.versionId)!;
    const per = scores.get(r.id);
    const { total, parts, reviewers } = combineScores(def, [...(per?.values() ?? [])]);
    return {
      id: r.id,
      name: r.snapshot?.name || r.snapshot?.email || "",
      status: STATUS_LABEL[r.status],
      statusKey: r.status,
      submittedAt: r.submittedAt,
      total,
      parts,
      reviewers,
      /** Waiting for a score from whoever is asking. */
      waiting: atLeast(role, "reviewer") && (r.userId !== user.id || form.settings.allowSelfDecide) && !reviewDone(def, r.answers, { signedIn: false, hca: {} }, per?.get(user.id)),
    };
  });
  people.sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || (a.submittedAt?.getTime() ?? 0) - (b.submittedAt?.getTime() ?? 0));
  return { questions: [...questions.values()].reverse().map((f) => ({ id: f.id, label: f.label, weight: weightOf(f) })), rows: people };
});
