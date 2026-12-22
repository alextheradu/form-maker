// Sends the newest response again, so whoever set this up can see it arrive.
import { and, desc, eq, notInArray } from "drizzle-orm";
import { responses } from "../../../../../db/schema";
import { isChannelId } from "../../../../../../shared/forms/logic";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "integration-test", 10, 60);
  const row = await requireIntegration(event, form);
  if (row.type === "slack") {
    const channel = String((await readBody<{ channel?: string }>(event))?.channel ?? "").trim().toUpperCase();
    if (!isChannelId(channel)) throw createError({ statusCode: 400, statusMessage: "Use a channel ID like C0123ABCDEF" });
    const error = await (await slackBot(form.id))!.post(channel, `New responses to *${slackText(form.title)}* will show up here.`).then(() => null, (e: Error) => e.message);
    return { ok: !error, error, integration: integrationView(await requireIntegration(event, form)) };
  }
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
