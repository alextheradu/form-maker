// What a submission or record picker offers, filtered by ?q=.
export default defineEventHandler(async (event) => {
  rateLimit(event, "records", 120, 60);
  const { form, field } = await fieldRequest(event, ["submission_picker", "record_picker"], getRouterParam(event, "fieldId"));
  if (!field.picker) return { choices: [] };
  const search = String(getQuery(event).q ?? "").trim().slice(0, 100);
  try {
    return { choices: await choicesFor(form, field.picker, { search }) };
  } catch (e) {
    throw unavailable(e);
  }
});
