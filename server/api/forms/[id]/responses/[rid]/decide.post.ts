// Accept, ask for more info, or reject. Optionally tells them (Slack DM, else email) and runs accept actions.
import { and, eq, ne } from "drizzle-orm";
import { formVersions, responseEvents, responses } from "../../../../../db/schema";
import { DECISIONS, type Decision } from "../../../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  if (!form.settings.reviewable) throw createError({ statusCode: 409, statusMessage: "This form doesn't take decisions. Turn on reviewing in Settings." });
  const r = await requireResponse(event, form);
  const body = await readBody<{ decision?: string; note?: string; notify?: boolean }>(event);
  const decision = (DECISIONS as readonly string[]).includes(body?.decision ?? "") ? (body!.decision as Decision) : null;
  if (!decision) throw createError({ statusCode: 400, statusMessage: "Pick accept, needs info or reject" });
  if (r.status === "draft") throw createError({ statusCode: 409, statusMessage: "That response hasn't been sent yet" });
  if (r.status === "withdrawn") throw createError({ statusCode: 409, statusMessage: "They withdrew this response" });
  if (r.userId === user.id && !form.settings.allowSelfDecide) {
    throw createError({ statusCode: 403, statusMessage: "You can't decide your own response. Turn on “Allow deciding your own response” in Settings to test." });
  }
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) || null : null;
  const notify = body?.notify !== false && form.settings.notifyOnDecision;
  const now = new Date();
  const [updated] = await db
    .update(responses)
    .set({ status: decision, decisionNote: note, decidedBy: user.id, decidedAt: now, assigneeId: r.assigneeId ?? user.id })
    .where(and(eq(responses.id, r.id), ne(responses.status, "withdrawn")))
    .returning();
  if (!updated) throw createError({ statusCode: 409, statusMessage: "It changed while you were looking. Reload and try again." });

  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, updated.versionId)).limit(1);
  const effects = decision === "accepted" && r.status !== "accepted" && form.settings.acceptSlackChannels.length > 0;
  const lines = version ? await onDecided(form, version, updated, decision, user, notify) : [];
  // Undo is only offered when nothing left the building.
  const undoable = !notify && !effects;
  const [ev] = await db
    .insert(responseEvents)
    .values({ responseId: r.id, actorId: user.id, kind: "status", body: note, meta: { from: r.status, to: decision, notify, lines, undoable } })
    .returning({ id: responseEvents.id });
  return { ok: true, eventId: ev!.id, undoable, lines, status: decision };
});
