// Reverts a decision that had no outward effects (no message, no Slack invites), within five minutes.
import { and, eq } from "drizzle-orm";
import { responseEvents, responses } from "../../../../../db/schema";
import type { ResponseStatus } from "../../../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  const r = await requireResponse(event, form);
  const { eventId } = await readBody<{ eventId?: string }>(event);
  if (!isUuid(eventId)) throw createError({ statusCode: 400, statusMessage: "Which decision?" });
  const [ev] = await db
    .select()
    .from(responseEvents)
    .where(and(eq(responseEvents.id, eventId), eq(responseEvents.responseId, r.id), eq(responseEvents.kind, "status")))
    .limit(1);
  const meta = (ev?.meta ?? {}) as { from?: ResponseStatus; to?: string; undoable?: boolean };
  if (!ev || !meta.undoable || ev.actorId !== user.id || Date.now() - ev.createdAt.getTime() > 5 * 60_000 || r.status !== meta.to) {
    throw createError({ statusCode: 409, statusMessage: "That can't be undone anymore." });
  }
  const from = meta.from ?? "submitted";
  const keepDecision = ["accepted", "rejected", "needs_info"].includes(from);
  await db
    .update(responses)
    .set({ status: from, ...(keepDecision ? {} : { decisionNote: null, decidedBy: null, decidedAt: null }) })
    .where(eq(responses.id, r.id));
  await db.delete(responseEvents).where(eq(responseEvents.id, ev.id));
  return { ok: true, status: from };
});
