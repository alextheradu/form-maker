// The respondent's own page: forms they've filled in and where each one is at.
import { desc, eq, and, ne } from "drizzle-orm";
import { forms, responses } from "../db/schema";
import { STATUS_LABEL } from "../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const rows = await db
    .select({ id: responses.id, status: responses.status, submittedAt: responses.submittedAt, updatedAt: responses.updatedAt, slug: forms.slug, title: forms.title, settings: forms.settings, formStatus: forms.status })
    .from(responses)
    .innerJoin(forms, eq(responses.formId, forms.id))
    .where(and(eq(responses.userId, user.id), ne(forms.status, "archived")))
    .orderBy(desc(responses.updatedAt))
    .limit(100);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.status,
    statusLabel: r.status === "draft" ? "Not sent yet" : r.settings.reviewable ? STATUS_LABEL[r.status] : "Sent",
    submittedAt: r.submittedAt,
    updatedAt: r.updatedAt,
    open: r.formStatus === "open",
  }));
});
