import { count, eq } from "drizzle-orm";
import { integrations } from "../../../../db/schema";
import { cleanConfig, INTEGRATION_TYPES, type IntegrationType } from "../../../../../shared/integrations";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "integration", 20, 60);
  const body = (await readBody<{ type?: IntegrationType; config?: unknown; secret?: string }>(event)) ?? {};
  const type = INTEGRATION_TYPES.find((t) => t === body.type);
  if (!type) throw createError({ statusCode: 400, statusMessage: "Unknown integration" });
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(integrations).where(eq(integrations.formId, form.id));
  if (n >= 20) throw createError({ statusCode: 409, statusMessage: "A form can have at most 20 integrations" });

  const config = cleanConfig(type, body.config);
  const secret = typeof body.secret === "string" ? body.secret.trim() : "";
  await checkCredentials(type, config, secret);
  const [row] = await db
    .insert(integrations)
    .values({ formId: form.id, type, config: config!, secret: seal(secret) })
    .returning();
  return { integration: integrationView(row!) };
});
