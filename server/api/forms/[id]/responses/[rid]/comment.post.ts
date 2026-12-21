// Internal notes; the person who sent it never sees these.
import { responseEvents } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  const r = await requireResponse(event, form);
  const { body } = await readBody<{ body?: string }>(event);
  const text = typeof body === "string" ? body.trim().slice(0, 5000) : "";
  if (!text) throw createError({ statusCode: 400, statusMessage: "Write something first" });
  const [ev] = await db.insert(responseEvents).values({ responseId: r.id, actorId: user.id, kind: "comment", body: text }).returning();
  return { ok: true, event: { id: ev!.id, kind: "comment", body: text, createdAt: ev!.createdAt, actor: { id: user.id, name: user.name, me: true } } };
});
