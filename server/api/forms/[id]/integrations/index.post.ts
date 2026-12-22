import { and, count, eq } from "drizzle-orm";
import { forms, integrations } from "../../../../db/schema";
import { cleanConfig, INTEGRATION_TYPES, type IntegrationType } from "../../../../../shared/integrations";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "editor");
  rateLimit(event, "integration", 20, 60);
  const body = (await readBody<{ type?: IntegrationType; config?: unknown; secret?: string; copyFrom?: string }>(event)) ?? {};
  const type = INTEGRATION_TYPES.find((t) => t === body.type);
  if (!type) throw createError({ statusCode: 400, statusMessage: "Unknown integration" });
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(integrations).where(eq(integrations.formId, form.id));
  if (n >= 20) throw createError({ statusCode: 409, statusMessage: "A form can have at most 20 integrations" });

  let secret = typeof body.secret === "string" ? body.secret.trim() : "";
  // A Slack bot from another form of theirs.
  if (type === "slack" && isUuid(body.copyFrom)) {
    const [from] = await db
      .select({ secret: integrations.secret })
      .from(integrations)
      .innerJoin(forms, eq(forms.id, integrations.formId))
      .where(and(eq(integrations.id, body.copyFrom), eq(integrations.type, "slack"), eq(forms.ownerId, user.id)))
      .limit(1);
    if (!from) throw createError({ statusCode: 404, statusMessage: "That bot isn't connected anymore" });
    secret = unseal(from.secret);
  }
  const config = await checkCredentials(type, cleanConfig(type, body.config), secret);
  // A form speaks through one bot, so a new one takes the old one's place.
  if (type === "slack") {
    const [row] = await db
      .update(integrations)
      .set({ config, secret: seal(secret), lastError: null })
      .where(and(eq(integrations.formId, form.id), eq(integrations.type, "slack")))
      .returning();
    if (row) return { integration: integrationView(row) };
  }
  const [row] = await db
    .insert(integrations)
    .values({ formId: form.id, type, config, secret: seal(secret) })
    .returning();
  return { integration: integrationView(row!) };
});
