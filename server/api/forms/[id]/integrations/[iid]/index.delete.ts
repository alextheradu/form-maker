import { eq } from "drizzle-orm";
import { integrations } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const row = await requireIntegration(event, form);
  await db.delete(integrations).where(eq(integrations.id, row.id));
  return { ok: true };
});
