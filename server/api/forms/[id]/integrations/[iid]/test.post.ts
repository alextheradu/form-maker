// Sends the newest response again, so whoever set this up can see it arrive.
import { and, desc, eq, notInArray } from "drizzle-orm";
import { responses } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "integration-test", 10, 60);
  const row = await requireIntegration(event, form);
  if (!sends(row)) throw createError({ statusCode: 409, statusMessage: "Responses aren't sent there" });
  const [latest] = await db
    .select()
    .from(responses)
    .where(and(eq(responses.formId, form.id), notInArray(responses.status, ["draft"])))
    .orderBy(desc(responses.submittedAt))
    .limit(1);
  if (!latest) throw createError({ statusCode: 409, statusMessage: "Send the form a response first, then test with it" });
  const result = await runIntegration(row, form, await versionDef(latest.versionId), latest, await filesFor(latest.id));
  return { ok: !result.error, error: result.error, integration: integrationView(result.integration) };
});
