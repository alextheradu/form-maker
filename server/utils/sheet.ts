// Every question that ever appeared, newest wording first, so old answers still have a column (cont.d).
import { and, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm";
import { files, formVersions, responses } from "../db/schema";
import { displayAnswer, isInput } from "../../shared/forms/fields";
import { STATUS_LABEL, type FileRef, type FormField, type ResponseStatus } from "../../shared/forms/types";

export async function sheet(formId: string, statuses?: ResponseStatus[]) {
  const where: SQL[] = [eq(responses.formId, formId), statuses?.length ? inArray(responses.status, statuses) : ne(responses.status, "draft")];
  const rows = await db.select().from(responses).where(and(...where)).orderBy(sql`${responses.submittedAt} desc nulls last`, desc(responses.updatedAt)).limit(20000);
  const versions = await db.select().from(formVersions).where(eq(formVersions.formId, formId)).orderBy(desc(formVersions.version));
  const columns: FormField[] = [];
  const seen = new Set<string>();
  for (const v of versions)
    for (const f of v.definition.pages.flatMap((p) => p.fields))
      if (isInput(f.type) && !seen.has(f.id)) {
        seen.add(f.id);
        columns.push(f);
      }
  const ids = rows.map((r) => r.id);
  const fileRows = ids.length ? await db.select({ id: files.id, name: files.name, size: files.size, mime: files.mime }).from(files).where(inArray(files.responseId, ids)) : [];
  const fileMap = new Map<string, FileRef>(fileRows.map((f) => [f.id, f]));
  return {
    columns,
    files: fileMap,
    rows: rows.map((r) => ({
      id: r.id,
      name: r.snapshot?.name ?? "",
      email: r.snapshot?.email ?? "",
      slackId: r.snapshot?.slackId ?? "",
      status: STATUS_LABEL[r.status],
      statusKey: r.status,
      submittedAt: r.submittedAt,
      updatedAt: r.updatedAt,
      starred: r.starred,
      score: r.score,
      reviewScore: r.reviewScore,
      duration: r.meta.duration ?? null,
      url: r.meta.url ?? {},
      variables: r.meta.variables ?? {},
      answers: r.answers,
      cells: columns.map((f) => displayAnswer(f, r.answers[f.id] ?? null, fileMap)),
    })),
  };
}
