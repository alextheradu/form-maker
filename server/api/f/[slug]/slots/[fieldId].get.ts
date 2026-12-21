// Free times for a scheduling question.
import { openSlots } from "../../../../../shared/forms/schedule";

export default defineEventHandler(async (event) => {
  rateLimit(event, "slots", 60, 60);
  const { form, field, user } = await fieldRequest(event, ["schedule"], getRouterParam(event, "fieldId"));
  const c = field.schedule!;
  // While editing, the slot they already hold is still theirs to keep.
  const { sent } = await mine(form.id, user, user ? null : tokenHashOf(event, form.id));
  try {
    const free = openSlots(c, await bookedTimes(db, form.id, field.id, sent?.id), await calendarBusy(form, c));
    return { slots: free.map((s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() })) };
  } catch (e) {
    throw unavailable(e);
  }
});
