// Views, starts, completions and where people drop off. Counted per anonymous visitor.
import { and, eq, gte, inArray, isNotNull, notInArray, sql } from "drizzle-orm";
import { formEvents, formVersions, responses } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  const days = Math.min(365, Math.max(1, Number(getQuery(event).days ?? 30) || 30));
  const since = new Date(Date.now() - days * 86_400_000);

  const kinds = await db
    .select({ kind: formEvents.kind, n: sql<number>`count(distinct ${formEvents.visitorId})::int` })
    .from(formEvents)
    .where(and(eq(formEvents.formId, form.id), gte(formEvents.createdAt, since)))
    .groupBy(formEvents.kind);
  const k = Object.fromEntries(kinds.map((x) => [x.kind, x.n])) as Record<string, number>;

  const sentRows = await db
    .select({ submittedAt: responses.submittedAt, duration: sql<number | null>`(${responses.meta}->>'duration')::int` })
    .from(responses)
    .where(and(eq(responses.formId, form.id), notInArray(responses.status, ["draft"]), isNotNull(responses.submittedAt), gte(responses.submittedAt, since)));
  const [partials] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(responses)
    .where(and(eq(responses.formId, form.id), eq(responses.status, "draft"), gte(responses.createdAt, since)));

  const perDayRows = await db
    .select({ day: sql<string>`to_char(date_trunc('day', ${formEvents.createdAt}), 'YYYY-MM-DD')`, kind: formEvents.kind, n: sql<number>`count(distinct ${formEvents.visitorId})::int` })
    .from(formEvents)
    .where(and(eq(formEvents.formId, form.id), gte(formEvents.createdAt, since), inArray(formEvents.kind, ["view", "submit"])))
    .groupBy(sql`1`, formEvents.kind);

  const pageRows = await db
    .select({ pageId: formEvents.pageId, n: sql<number>`count(distinct ${formEvents.visitorId})::int` })
    .from(formEvents)
    .where(and(eq(formEvents.formId, form.id), eq(formEvents.kind, "page"), gte(formEvents.createdAt, since)))
    .groupBy(formEvents.pageId);
  const [version] = form.publishedVersionId ? await db.select().from(formVersions).where(eq(formVersions.id, form.publishedVersionId)).limit(1) : [];
  const def = version?.definition ?? form.definition;
  const reached = new Map(pageRows.map((p) => [p.pageId, p.n]));

  const durations = sentRows.map((r) => r.duration).filter((d): d is number => typeof d === "number" && d > 0 && d < 86400 * 7).sort((a, b) => a - b);
  const median = durations.length ? durations[Math.floor(durations.length / 2)]! : null;
  const submits = sentRows.length;
  const views = k.view ?? 0;
  const starts = k.start ?? 0;

  const dayList = Array.from({ length: Math.min(days, 90) }, (_, i) => new Date(Date.now() - (Math.min(days, 90) - 1 - i) * 86_400_000).toISOString().slice(0, 10));
  const sentByDay = new Map<string, number>();
  for (const r of sentRows) if (r.submittedAt) sentByDay.set(r.submittedAt.toISOString().slice(0, 10), (sentByDay.get(r.submittedAt.toISOString().slice(0, 10)) ?? 0) + 1);
  return {
    days,
    views,
    starts,
    submits,
    partials: partials?.n ?? 0,
    startRate: views ? Math.round((starts / views) * 1000) / 10 : null,
    completionRate: starts ? Math.round((Math.min(submits, starts) / starts) * 1000) / 10 : views ? Math.round((submits / views) * 1000) / 10 : null,
    medianSeconds: median,
    perDay: dayList.map((d) => ({
      day: d,
      views: perDayRows.find((r) => r.day === d && r.kind === "view")?.n ?? 0,
      submits: sentByDay.get(d) ?? 0,
    })),
    pages: def.pages.map((p, i) => ({ id: p.id, title: p.title || `Page ${i + 1}`, reached: reached.get(p.id) ?? (i === 0 ? starts : 0) })),
  };
});
