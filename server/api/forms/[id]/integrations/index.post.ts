import { count, eq } from "drizzle-orm";
import { integrations } from "../../../../db/schema";
import { cleanAirtableConfig, cleanDiscordConfig, DISCORD_WEBHOOK, type IntegrationType } from "../../../../../shared/integrations";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "integration", 20, 60);
  const body = (await readBody<{ type?: IntegrationType; config?: unknown; secret?: string }>(event)) ?? {};
  const secret = typeof body.secret === "string" ? body.secret.trim() : "";
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(integrations).where(eq(integrations.formId, form.id));
  if (n >= 10) throw createError({ statusCode: 409, statusMessage: "A form can have at most 10 integrations" });

  if (body.type === "airtable") {
    const config = cleanAirtableConfig(body.config);
    if (!secret || secret.length > 300) throw createError({ statusCode: 400, statusMessage: "Paste an Airtable token" });
    if (!config) throw createError({ statusCode: 400, statusMessage: "Pick a base and a table" });
    const [row] = await db.insert(integrations).values({ formId: form.id, type: "airtable", config, secret: seal(secret) }).returning();
    return { integration: integrationView(row!) };
  }
  if (body.type === "discord") {
    if (!DISCORD_WEBHOOK.test(secret)) throw createError({ statusCode: 400, statusMessage: "Paste a webhook URL from Discord (it starts with https://discord.com/api/webhooks/)" });
    const [row] = await db
      .insert(integrations)
      .values({ formId: form.id, type: "discord", config: cleanDiscordConfig(body.config), secret: seal(secret) })
      .returning();
    return { integration: integrationView(row!) };
  }
  throw createError({ statusCode: 400, statusMessage: "Unknown integration" });
});
