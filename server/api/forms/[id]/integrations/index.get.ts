import { asc, eq } from "drizzle-orm";
import { integrations } from "../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const rows = await db.select().from(integrations).where(eq(integrations.formId, form.id)).orderBy(asc(integrations.createdAt));
  return { integrations: rows.map(integrationView) };
});
