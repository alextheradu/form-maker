import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { files, formVersions, responseEvents, responses, users } from "../../../../../db/schema";
import { isIdentifying, scoredFields, withScoring } from "../../../../../../shared/forms/scoring";
import { allFields } from "../../../../../../shared/forms/logic";

export default defineEventHandler(async (event) => {
  const { form, user, role } = await requireForm(event, "viewer");
  const r = await requireResponse(event, form);
  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, r.versionId)).limit(1);
  const def = withScoring(version?.definition ?? form.definition, form.settings);

  const events = await db
    .select({ e: responseEvents, actorName: users.name, actorSlack: users.slackId })
    .from(responseEvents)
    .leftJoin(users, eq(responseEvents.actorId, users.id))
    .where(eq(responseEvents.responseId, r.id))
    .orderBy(asc(responseEvents.createdAt));
  const fileRows = await db.select({ id: files.id, name: files.name, size: files.size, mime: files.mime }).from(files).where(eq(files.responseId, r.id));
  const scores = (await currentScores([r.id])).get(r.id) ?? new Map();
  const reviewerIds = [...scores.keys()];
  const reviewers = reviewerIds.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, reviewerIds)) : [];
  const others = r.userId
    ? await db
        .select({ id: responses.id, status: responses.status, submittedAt: responses.submittedAt })
        .from(responses)
        .where(and(eq(responses.formId, form.id), eq(responses.userId, r.userId), ne(responses.id, r.id), ne(responses.status, "draft")))
        .orderBy(desc(responses.submittedAt))
        .limit(20)
    : [];
  const [assignee] = r.assigneeId ? await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, r.assigneeId)).limit(1) : [];
  const [respondentUser] = r.userId ? await db.select({ verificationStatus: users.verificationStatus, yswsEligible: users.yswsEligible, slackId: users.slackId }).from(users).where(eq(users.id, r.userId)).limit(1) : [];

  return {
    response: {
      id: r.id,
      status: r.status,
      answers: r.answers,
      snapshot: r.snapshot,
      meta: r.meta,
      score: r.score,
      reviewScore: r.reviewScore,
      starred: r.starred,
      decisionNote: r.decisionNote,
      decidedAt: r.decidedAt,
      submittedAt: r.submittedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      versionId: r.versionId,
      version: version?.version ?? null,
      own: !!r.userId && r.userId === user.id,
      assignee: assignee ?? null,
      respondent: respondentUser ?? null,
    },
    definition: def,
    files: fileRows.map((f) => ({ ...f, url: fileUrl(f) })),
    identifying: allFields(def).filter(isIdentifying).map((f) => f.id),
    scored: scoredFields(def).map((f) => ({ id: f.id, label: f.label, rubric: f.rubric ?? null, weight: f.weight ?? 1 })),
    scores: [...scores.entries()].map(([actorId, m]) => ({ actorId, name: reviewers.find((x) => x.id === actorId)?.name ?? null, score: m.score ?? null, parts: m.parts ?? {}, blind: !!m.blind, at: m.at, mine: actorId === user.id })),
    events: events.map(({ e, actorName, actorSlack }) => ({ id: e.id, kind: e.kind, body: e.body, meta: e.meta, createdAt: e.createdAt, actor: e.actorId ? { id: e.actorId, name: actorName, slackId: actorSlack, me: e.actorId === user.id } : null })),
    others,
    canDecide: atLeast(role, "reviewer") && form.settings.reviewable,
    canEdit: atLeast(role, "editor"),
    allowSelfDecide: form.settings.allowSelfDecide,
    notifyDefault: form.settings.notifyOnDecision,
  };
});
