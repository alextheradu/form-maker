import { and, asc, count, desc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import { responses, users } from "../../../../db/schema";
import { displayAnswer, isInput } from "../../../../../shared/forms/fields";
import { allFields } from "../../../../../shared/forms/logic";
import { RESPONSE_STATUSES, type ResponseStatus } from "../../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "viewer");
  const q = getQuery(event);
  const statusParam = String(q.status ?? "all");
  const conds: (SQL | undefined)[] = [eq(responses.formId, form.id)];
  if (statusParam === "all") conds.push(ne(responses.status, "draft"));
  else if (statusParam === "open") conds.push(inArray(responses.status, ["submitted", "in_review", "needs_info"]));
  else if (statusParam === "decided") conds.push(inArray(responses.status, ["accepted", "rejected"]));
  else if ((RESPONSE_STATUSES as readonly string[]).includes(statusParam)) conds.push(eq(responses.status, statusParam as ResponseStatus));
  else conds.push(ne(responses.status, "draft"));
  if (q.starred === "1") conds.push(eq(responses.starred, true));
  if (q.mine === "1") conds.push(eq(responses.assigneeId, user.id));
  const search = typeof q.q === "string" ? q.q.trim().slice(0, 200) : "";
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(sql`${responses.snapshot}->>'name'`, like), ilike(sql`${responses.snapshot}->>'email'`, like), ilike(sql`${responses.answers}::text`, like)));
  }
  const where = and(...conds);
  const sort = String(q.sort ?? "newest");
  const order =
    sort === "oldest"
      ? [asc(responses.submittedAt), asc(responses.createdAt)]
      : sort === "score"
        ? [sql`${responses.score} desc nulls last`, desc(responses.submittedAt)]
        : sort === "review"
          ? [sql`${responses.reviewScore} desc nulls last`, desc(responses.submittedAt)]
          : sort === "updated"
            ? [desc(responses.updatedAt)]
            : [sql`${responses.submittedAt} desc nulls last`, desc(responses.createdAt)];
  const limit = Math.min(200, Math.max(1, Number(q.limit ?? 50) || 50));
  const page = Math.max(0, Number(q.page ?? 0) || 0);

  const [rows, [{ n: total } = { n: 0 }], byStatus] = await Promise.all([
    db
      .select({ r: responses, assigneeName: users.name })
      .from(responses)
      .leftJoin(users, eq(responses.assigneeId, users.id))
      .where(where)
      .orderBy(...order)
      .limit(limit)
      .offset(page * limit),
    db.select({ n: count() }).from(responses).where(where),
    db.select({ status: responses.status, n: count() }).from(responses).where(eq(responses.formId, form.id)).groupBy(responses.status),
  ]);

  const def = form.definition;
  const fields = allFields(def).filter((f) => isInput(f.type) && f.type !== "hidden");
  const scores = await currentScores(rows.map((x) => x.r.id));
  return {
    total,
    page,
    limit,
    counts: Object.fromEntries(byStatus.map((s) => [s.status, s.n])),
    rows: rows.map(({ r, assigneeName }) => {
      // First thing they wrote, for the list. Skips option ids, links and booleans (like cont.d).
      const firstText = fields.find((f) => (f.type === "long_text" || f.type === "short_text") && typeof r.answers[f.id] === "string" && f.ref !== "name");
      const mine = scores.get(r.id)?.get(user.id);
      return {
        id: r.id,
        status: r.status,
        name: r.snapshot?.name ?? null,
        email: r.snapshot?.email ?? null,
        slackId: r.snapshot?.slackId ?? null,
        submittedAt: r.submittedAt,
        updatedAt: r.updatedAt,
        preview: firstText ? displayAnswer(firstText, r.answers[firstText.id]).slice(0, 160) : "",
        score: r.score,
        reviewScore: r.reviewScore,
        reviewers: scores.get(r.id)?.size ?? 0,
        myScore: mine?.score ?? null,
        starred: r.starred,
        assignee: r.assigneeId ? { id: r.assigneeId, name: assigneeName } : null,
        own: !!r.userId && r.userId === user.id,
      };
    }),
  };
});
