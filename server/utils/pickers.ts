// Choices for submission and record pickers. They come from places respondents can't open themselves,
// so only the label (and the detail line the editor chose) ever leaves the server.

import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import { forms, formVersions, responses, users, type Form } from "../db/schema";
import { displayAnswer } from "../../shared/forms/fields";
import { allFields } from "../../shared/forms/logic";
import type { FormDefinition, PickerSource, PickValue } from "../../shared/forms/types";

export type Choice = { id: string; label: string; detail?: string };
const SHOWN = 50;
const UUID_ONLY = /^[0-9a-f-]{36}$/i;

/** The form's owner has to be able to see the form it reads from. */
async function mayRead(form: Form, sourceId: string) {
  if (!form.ownerId) return false;
  const [owner] = await db.select().from(users).where(eq(users.id, form.ownerId)).limit(1);
  const [source] = await db.select({ id: forms.id, ownerId: forms.ownerId }).from(forms).where(eq(forms.id, sourceId)).limit(1);
  return !!owner && !!source && !!(await formRole(owner, source));
}

async function fromForm(form: Form, s: Extract<PickerSource, { from: "form" }>, want: { search?: string; ids?: string[] }): Promise<Choice[]> {
  if (!(await mayRead(form, s.formId))) throw new Error("The form this picks from isn't available");
  const ids = want.ids?.filter((x) => UUID_ONLY.test(x));
  const rows = await db
    .select({ id: responses.id, answers: responses.answers, def: formVersions.definition })
    .from(responses)
    .innerJoin(formVersions, eq(responses.versionId, formVersions.id))
    .where(and(eq(responses.formId, s.formId), s.acceptedOnly ? eq(responses.status, "accepted") : notInArray(responses.status, ["draft", "withdrawn"]), ids ? inArray(responses.id, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]) : undefined))
    .orderBy(desc(responses.submittedAt))
    .limit(5000);
  const text = (r: (typeof rows)[number], id: string | undefined) => {
    const f = id ? allFields(r.def).find((x) => x.id === id) : undefined;
    return f ? displayAnswer(f, r.answers[f.id]).slice(0, 300) : "";
  };
  const q = want.search?.toLowerCase() ?? "";
  return rows
    .map((r) => ({ id: r.id, label: text(r, s.labelField), detail: text(r, s.detailField) || undefined }))
    .filter((c) => c.label && (!q || `${c.label} ${c.detail ?? ""}`.toLowerCase().includes(q)))
    .slice(0, SHOWN);
}

type AirtableRecord = { id: string; fields: Record<string, unknown> };
const cell = (v: unknown): string => (v === null || v === undefined ? "" : Array.isArray(v) ? v.map(cell).join(", ") : typeof v === "object" ? String((v as { name?: string }).name ?? "") : String(v)).slice(0, 300);

async function fromAirtable(form: Form, s: Extract<PickerSource, { from: "airtable" }>, want: { search?: string; ids?: string[] }): Promise<Choice[]> {
  const account = await connection(form.id, "airtable", s.connectionId);
  if (!account) throw new Error("This form's Airtable account isn't connected anymore");
  const token = unseal(account.secret);
  const path = `/${s.baseId}/${s.tableId}`;
  const choice = (r: AirtableRecord): Choice => ({ id: r.id, label: cell(r.fields[s.labelField]), detail: s.detailField ? cell(r.fields[s.detailField]) || undefined : undefined });
  if (want.ids) {
    const found = await Promise.all(want.ids.filter((x) => /^rec\w{8,24}$/.test(x)).map((id) => airtable<AirtableRecord>(token, `${path}/${id}?returnFieldsByFieldId=true`).catch(() => null)));
    return found.flatMap((r) => (r ? [choice(r)] : []));
  }
  const q = new URLSearchParams({ pageSize: String(SHOWN), returnFieldsByFieldId: "true" });
  for (const f of [s.labelField, s.detailField]) if (f) q.append("fields[]", f);
  // Formulas take the column's name, not its id.
  if (want.search) q.set("filterByFormula", `SEARCH(LOWER("${want.search.replace(/[\\"]/g, "\\$&")}"), LOWER({${s.labelName.replace(/[\\}]/g, "\\$&")}} & ""))`);
  const { records } = await airtable<{ records: AirtableRecord[] }>(token, `${path}?${q}`);
  return records.map(choice).filter((c) => c.label);
}

export const choicesFor = (form: Form, s: PickerSource, want: { search?: string; ids?: string[] }) => (s.from === "form" ? fromForm(form, s, want) : fromAirtable(form, s, want));

/** Re-reads what was picked, so labels are the source's own and nothing made up gets saved. */
export async function checkPicks(form: Form, s: PickerSource, v: PickValue): Promise<{ error: string } | { value: PickValue }> {
  const found = new Map((await choicesFor(form, s, { ids: v.items.map((i) => i.id) })).map((c) => [c.id, c.label]));
  if (v.items.some((i) => !found.has(i.id))) return { error: "Something you picked isn't available anymore. Pick again." };
  return { value: { items: v.items.map((i) => ({ id: i.id, label: found.get(i.id)! })) } };
}

/** Editors may only point a picker at a form they can see themselves. */
export async function assertPickerAccess(userId: string, next: FormDefinition, prev?: FormDefinition) {
  const sources = (d?: FormDefinition) => new Set(d ? allFields(d).flatMap((f) => (f.picker?.from === "form" ? [f.picker.formId] : [])) : []);
  const before = sources(prev);
  const added = [...sources(next)].filter((x) => !before.has(x));
  if (!added.length) return;
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const rows = await db.select({ id: forms.id, ownerId: forms.ownerId }).from(forms).where(inArray(forms.id, added));
  for (const id of added) {
    const row = rows.find((r) => r.id === id);
    if (!row || !(await formRole(user ?? null, row))) throw createError({ statusCode: 403, statusMessage: "You don't have access to a form one of the pickers reads from" });
  }
}
