import { eq } from "drizzle-orm";
import { integrations } from "../../../../../db/schema";
import { cleanConfig } from "../../../../../../shared/integrations";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const row = await requireIntegration(event, form);
  const body = (await readBody<{ enabled?: boolean; config?: unknown; secret?: string }>(event)) ?? {};
  const patch: Partial<typeof integrations.$inferInsert> = {};
  if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
  if (body.config !== undefined) {
    const config = cleanConfig(row.type, body.config);
    if (!config) throw createError({ statusCode: 400, statusMessage: row.type === "stripe" ? "Check the publishable key" : "Pick a base and a table" });
    patch.config = config;
    patch.lastError = null;
  }
  if (typeof body.secret === "string" && body.secret.trim()) {
    patch.config = await checkCredentials(row.type, patch.config ?? row.config, body.secret.trim());
    patch.secret = seal(body.secret.trim());
    patch.lastError = null;
  }
  if (!Object.keys(patch).length) return { integration: integrationView(row) };
  const [saved] = await db.update(integrations).set(patch).where(eq(integrations.id, row.id)).returning();
  return { integration: integrationView(saved!) };
});
