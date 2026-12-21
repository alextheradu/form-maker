// Sends responses to Airtable and Discord. A failure is saved on the integration, where the
// Integrate tab shows it, and never reaches the person submitting.

import { and, eq } from "drizzle-orm";
import { integrations, responses, type Form, type Integration, type Response } from "../db/schema";
import { allFields } from "../../shared/forms/logic";
import { displayAnswer, exportValue, isUpload } from "../../shared/forms/fields";
import type { FileRef, FormDefinition, PickValue } from "../../shared/forms/types";
import type { AirtableConfig, DiscordConfig, IntegrationType, IntegrationView } from "../../shared/integrations";

export const integrationView = (i: Integration): IntegrationView => ({
  id: i.id,
  type: i.type,
  config: i.config,
  enabled: i.enabled,
  lastRunAt: i.lastRunAt?.toISOString() ?? null,
  lastError: i.lastError,
});

export async function requireIntegration(event: Parameters<typeof getRouterParam>[0], form: Pick<Form, "id">): Promise<Integration> {
  const iid = getRouterParam(event, "iid");
  if (!isUuid(iid)) throw createError({ statusCode: 404, statusMessage: "Integration not found" });
  const [row] = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.id, iid), eq(integrations.formId, form.id)))
    .limit(1);
  if (!row) throw createError({ statusCode: 404, statusMessage: "Integration not found" });
  return row;
}

/** A form's connected account of one kind, or null if it was removed. */
export async function connection(formId: string, type: IntegrationType, id: string | undefined): Promise<Integration | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.id, id), eq(integrations.formId, formId), eq(integrations.type, type)))
    .limit(1);
  return row ?? null;
}

// ---------- Airtable ----------

export async function airtable<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${env.airtableApiUrl}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { type?: string; message?: string } | string };
  if (!res.ok) {
    const e = json.error;
    const detail = typeof e === "string" ? e : (e?.message ?? e?.type ?? "");
    if (res.status === 401) throw new Error("Airtable didn't accept that token");
    if (res.status === 403) throw new Error("That token can't do this. It needs the data.records:write and schema.bases:read scopes and access to the base.");
    throw new Error(`Airtable said: ${detail || `HTTP ${res.status}`}`);
  }
  return json as T;
}

function airtableFields(form: Form, config: AirtableConfig, def: FormDefinition, r: Response, files: Map<string, FileRef>) {
  const fields = new Map(allFields(def).map((f) => [f.id, f]));
  const meta: Record<string, unknown> = {
    "meta:submitted_at": r.submittedAt?.toISOString() ?? null,
    "meta:response_id": r.id,
    "meta:name": r.snapshot?.name ?? null,
    "meta:email": r.snapshot?.email ?? null,
    "meta:slack_id": r.snapshot?.slackId ?? null,
    "meta:score": r.score,
    "meta:link": adminLink(form, r),
  };
  const out: Record<string, unknown> = {};
  for (const { column, source, linked } of config.mapping) {
    if (source in meta) {
      out[column] = meta[source];
      continue;
    }
    const f = fields.get(source);
    if (!f) continue;
    const v = r.answers[f.id];
    if (v === undefined || v === null) out[column] = null;
    // A record picked from Airtable can go into a linked record column as the record itself.
    else if (f.type === "record_picker" && linked) out[column] = (v as PickValue).items.map((x) => x.id);
    // Uploads are private, so Airtable gets links that open for the form's team.
    else if (isUpload(f.type)) out[column] = (Array.isArray(v) ? v : []).flatMap((id) => (files.has(id) ? [`${env.baseUrl}${fileUrl(files.get(id)!)}`] : [])).join("\n");
    else {
      const plain = f.type === "payment" || f.type === "schedule" ? displayAnswer(f, v) : exportValue(f, v);
      const flatList = Array.isArray(plain) && plain.every((x) => typeof x === "string");
      out[column] = plain !== null && typeof plain === "object" && !flatList ? displayAnswer(f, v, files) : plain;
    }
  }
  return out;
}

async function sendToAirtable(i: Integration, form: Form, def: FormDefinition, r: Response, files: Map<string, FileRef>) {
  const config = i.config as AirtableConfig;
  const token = unseal(i.secret);
  const fields = airtableFields(form, config, def, r, files);
  const path = `/${config.baseId}/${config.tableId}`;
  const existing = r.meta.airtable?.[i.id];
  if (existing) {
    await airtable(token, `${path}/${existing}`, { method: "PATCH", body: { fields, typecast: true } });
    return;
  }
  const record = await airtable<{ id: string }>(token, path, { method: "POST", body: { fields, typecast: true } });
  const [latest] = await db.select({ meta: responses.meta }).from(responses).where(eq(responses.id, r.id)).limit(1);
  if (latest) await db.update(responses).set({ meta: { ...latest.meta, airtable: { ...latest.meta.airtable, [i.id]: record.id } } }).where(eq(responses.id, r.id));
}

// ---------- Discord ----------

async function sendToDiscord(i: Integration, form: Form, def: FormDefinition, r: Response, files: Map<string, FileRef>) {
  const config = i.config as DiscordConfig;
  const who = r.snapshot?.name ?? r.snapshot?.email ?? "Someone";
  const lines = config.includeAnswers ? answerLines(def, r, files, 20).map((l) => (l.length > 300 ? `${l.slice(0, 300)}…` : l)) : [];
  const { res } = await safeFetch(unseal(i.secret), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: config.mention || undefined,
      allowed_mentions: { parse: config.mention ? ["roles", "users", "everyone"] : [] },
      embeds: [{ title: `New response to ${form.title}`.slice(0, 256), url: adminLink(form, r), description: [`From ${who}`, "", ...lines].join("\n").trim().slice(0, 4000), timestamp: (r.submittedAt ?? new Date()).toISOString() }],
    }),
  });
  if (!res.ok) throw new Error(res.status === 404 ? "That Discord webhook doesn't exist anymore" : `Discord answered HTTP ${res.status}`);
}

// ---------- running ----------

export async function runIntegration(i: Integration, form: Form, def: FormDefinition, r: Response, files: Map<string, FileRef>) {
  let lastError: string | null = null;
  try {
    if (i.type === "airtable") await sendToAirtable(i, form, def, r, files);
    else await sendToDiscord(i, form, def, r, files);
  } catch (e) {
    lastError = (e instanceof Error ? e.message : String(e)).slice(0, 500);
  }
  const [saved] = await db.update(integrations).set({ lastRunAt: new Date(), lastError }).where(eq(integrations.id, i.id)).returning();
  return { error: lastError, integration: saved ?? i };
}

/** Whether responses go here at all; Stripe, calendars and picker-only Airtable accounts just serve fields. */
export const sends = (i: Integration) => i.type === "discord" || (i.type === "airtable" && !!(i.config as AirtableConfig).tableId);

export async function runIntegrations(form: Form, def: FormDefinition, r: Response, files: Map<string, FileRef>, firstSubmit: boolean) {
  const rows = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.formId, form.id), eq(integrations.enabled, true)));
  // One at a time: two Airtable tables would otherwise race to save their record ids.
  for (const i of rows) if (sends(i) && (firstSubmit || i.type === "airtable")) await runIntegration(i, form, def, r, files);
}
