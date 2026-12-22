// Blind review (from cont.d): one response at a time, picked at random, with nothing on screen
// that says who sent it. Only scores given here count as blind, so ones scored with the name
// showing come back around for an unbiased look. ?include=decided adds already-decided ones.
import { and, eq, inArray, ne, or, isNull } from "drizzle-orm";
import { files, formVersions, responses } from "../../../db/schema";
import { isIdentifying, redact, reviewDone, scoredFields, withScoring } from "../../../../shared/forms/scoring";
import { allFields } from "../../../../shared/forms/logic";
import type { Answers } from "../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  const include = getQuery(event).include === "decided";
  const statuses = include ? ["submitted", "in_review", "needs_info", "accepted", "rejected"] as const : ["submitted", "in_review"] as const;
  const pool = await db
    .select({ id: responses.id, versionId: responses.versionId, answers: responses.answers, userId: responses.userId })
    .from(responses)
    .where(and(eq(responses.formId, form.id), inArray(responses.status, [...statuses]), or(isNull(responses.userId), ne(responses.userId, user.id))))
    .limit(2000);
  const scores = await currentScores(pool.map((p) => p.id));
  const defs = new Map<string, Awaited<ReturnType<typeof versionDef>>>();
  const remaining = [];
  for (const p of pool) {
    if (!defs.has(p.versionId)) defs.set(p.versionId, withScoring(await versionDef(p.versionId), form.settings));
    if (!reviewDone(defs.get(p.versionId)!, p.answers, { signedIn: false, hca: {} }, scores.get(p.id)?.get(user.id), { blindOnly: true })) remaining.push(p);
  }
  if (!remaining.length) return { done: true, remaining: 0, total: pool.length };
  const pick = remaining[Math.floor(Math.random() * remaining.length)]!;
  const [r] = await db.select().from(responses).where(eq(responses.id, pick.id)).limit(1);
  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, r!.versionId)).limit(1);
  const def = withScoring(version?.definition ?? form.definition, form.settings);

  // No names in the text; identifying answers go in a separate, folded map.
  const names = [r!.snapshot?.name, r!.snapshot?.email?.split("@")[0], r!.snapshot?.slackId].filter((x): x is string => !!x);
  const answers: Answers = {};
  const folded: Answers = {};
  for (const f of allFields(def)) {
    const v = r!.answers[f.id];
    if (v === undefined) continue;
    if (isIdentifying(f)) folded[f.id] = v;
    else answers[f.id] = typeof v === "string" ? redact(v, names) : Array.isArray(v) ? v.map((x) => (typeof x === "string" ? redact(x, names) : x)) : v;
  }
  const mine = scores.get(r!.id)?.get(user.id);
  const fileRows = await db.select({ id: files.id, name: files.name, size: files.size, mime: files.mime }).from(files).where(eq(files.responseId, r!.id));
  return {
    done: false,
    remaining: remaining.length,
    total: pool.length,
    response: { id: r!.id, status: r!.status, answers, folded, submittedAt: r!.submittedAt },
    definition: def,
    files: fileRows.map((f) => ({ ...f, url: fileUrl(f) })),
    scored: scoredFields(def).map((f) => ({ id: f.id, label: f.label, rubric: f.rubric ?? null, weight: f.weight ?? 1 })),
    myScore: mine?.blind ? { score: mine.score ?? null, parts: mine.parts ?? {} } : null,
  };
});
