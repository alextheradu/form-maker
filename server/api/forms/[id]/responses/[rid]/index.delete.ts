import { eq } from "drizzle-orm";
import { files, responses } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  const r = await requireResponse(event, form);
  await db.delete(files).where(eq(files.responseId, r.id));
  await db.delete(responses).where(eq(responses.id, r.id));
  return { ok: true };
});
