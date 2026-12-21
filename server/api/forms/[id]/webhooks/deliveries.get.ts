import { desc, eq } from "drizzle-orm";
import { webhookDeliveries } from "../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  return await db.select().from(webhookDeliveries).where(eq(webhookDeliveries.formId, form.id)).orderBy(desc(webhookDeliveries.createdAt)).limit(50);
});
