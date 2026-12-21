// "I'm looking at this": moves New to In review and assigns it, so they can't edit it under you.
import { and, eq } from "drizzle-orm";
import { responseEvents, responses } from "../../../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "reviewer");
  const r = await requireResponse(event, form);
  if (r.status !== "submitted") return { ok: true, status: r.status };
  await db.update(responses).set({ status: "in_review", assigneeId: user.id }).where(and(eq(responses.id, r.id), eq(responses.status, "submitted")));
  await db.insert(responseEvents).values({ responseId: r.id, actorId: user.id, kind: "status", meta: { from: "submitted", to: "in_review" } });
  return { ok: true, status: "in_review" };
});
