// Per-question charts, from the newest published version (or the draft if it was never published).
import { and, eq, notInArray } from "drizzle-orm";
import { formVersions, responses } from "../../../db/schema";
import { isInput } from "../../../../shared/forms/fields";
import { allFields } from "../../../../shared/forms/logic";
import { perDay, summarize } from "../../../../shared/forms/summary";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  const [version] = form.publishedVersionId ? await db.select().from(formVersions).where(eq(formVersions.id, form.publishedVersionId)).limit(1) : [];
  const def = version?.definition ?? form.definition;
  const rows = await db
    .select({ answers: responses.answers, submittedAt: responses.submittedAt, status: responses.status })
    .from(responses)
    .where(and(eq(responses.formId, form.id), notInArray(responses.status, ["draft", "withdrawn"])))
    .limit(20000);
  const fields = allFields(def).filter((f) => isInput(f.type) && f.type !== "hidden");
  return {
    total: rows.length,
    perDay: perDay(rows.flatMap((r) => (r.submittedAt ? [r.submittedAt] : [])), 30),
    fields: fields.map((f) => ({ id: f.id, label: f.label, type: f.type, summary: summarize(f, rows.map((r) => r.answers[f.id])) })),
  };
});
