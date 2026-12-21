// Funnel analytics: view, start (first answer), page reached. Anonymous visitor ids only.
export default defineEventHandler(async (event) => {
  rateLimit(event, "event", 240, 60);
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row?.version || row.form.status !== "open") return { ok: false };
  const body = await readBody<{ visitorId?: string; kind?: string; pageId?: string }>(event);
  const kind = body?.kind;
  if (kind !== "view" && kind !== "start" && kind !== "page") return { ok: false };
  if (typeof body.visitorId !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(body.visitorId)) return { ok: false };
  const pageId = typeof body.pageId === "string" && /^[a-z]_[a-z0-9]{1,24}$/.test(body.pageId) ? body.pageId : null;
  await trackEvent(row.form.id, body.visitorId, kind, pageId);
  return { ok: true };
});
