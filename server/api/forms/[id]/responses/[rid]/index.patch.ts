import { eq } from "drizzle-orm";
import { responses } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "reviewer");
  const r = await requireResponse(event, form);
  const body = await readBody<{ starred?: boolean; assigneeId?: string | null }>(event);
  const patch: Partial<typeof responses.$inferInsert> = {};
  if (typeof body?.starred === "boolean") patch.starred = body.starred;
  if (body?.assigneeId === null) patch.assigneeId = null;
  else if (isUuid(body?.assigneeId)) patch.assigneeId = body!.assigneeId;
  if (Object.keys(patch).length) await db.update(responses).set(patch).where(eq(responses.id, r.id));
  return { ok: true };
});
