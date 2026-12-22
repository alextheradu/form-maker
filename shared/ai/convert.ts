// Between the plain forms an AI reads and writes and the real ones. Editing goes by id: a question
// that comes back with its id keeps everything the AI wasn't told about, such as its logic.

import { NEEDS_SETUP, isInput, newField, newId, opt, refFromLabel, takesOptions } from "../forms/fields";
import { stripMarkdown } from "../forms/markdown";
import { FIELD_TYPES, HCA_KEYS, type FieldOption, type FieldType, type FieldWidth, type FormDefinition, type FormField, type FormPage } from "../forms/types";

type Loose<T> = { [K in keyof T]?: unknown };
export type PlainField = { id: string; type: string; label: string; help: string; ref: string; required: boolean; placeholder: string; options: string[]; columns: string[]; min: number | null; max: number | null; width: string; hcaPrefill: string };
export type PlainPage = { id: string; title: string; description: string; fields: Loose<PlainField>[] };
export type PlainForm = { pages: Loose<PlainPage>[]; endingTitle: string; endingBody: string };

/** Whatever was sent, as a list of objects. */
const objects = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x)) : []);
const words = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" || typeof x === "number").map(String) : []);
const text = (v: unknown) => (typeof v === "string" ? v : undefined);
/** Same wording keeps its id, so answers already sent still point at the right option. */
const relabel = (labels: string[], before: FieldOption[] = []) => {
  const left = [...before];
  return labels.map((l) => {
    const i = left.findIndex((o) => o.label === l);
    return i === -1 ? opt(l) : left.splice(i, 1)[0]!;
  });
};

function toField(f: Loose<PlainField>, before: FormField | undefined): FormField | null {
  const type = (FIELD_TYPES as readonly unknown[]).includes(f.type) ? (f.type as FieldType) : before?.type;
  if (!type || (type !== before?.type && NEEDS_SETUP.has(type))) return before ? { ...before } : null;
  const field: FormField = before && before.type === type ? { ...before } : { ...newField(type), ...(before ? { id: before.id, ...(before.ref ? { ref: before.ref } : {}), ...(before.showIf ? { showIf: before.showIf } : {}) } : {}) };
  field.label = text(f.label) || before?.label || "Untitled question";
  // Left out means leave it; empty means clear it.
  const set = <K extends "help" | "placeholder">(k: K) => {
    const v = text(f[k]);
    if (v) field[k] = v;
    else if (v === "") delete field[k];
  };
  set("help");
  set("placeholder");
  if (text(f.ref) && !before) field.ref = refFromLabel(text(f.ref)!);
  if (typeof f.required === "boolean") field.required = f.required || undefined;
  if (typeof f.width === "string") field.width = f.width === "full" ? undefined : (f.width as FieldWidth);
  if (words(f.options).length && takesOptions(type)) field.options = relabel(words(f.options).slice(0, 200), before?.options);
  if (words(f.columns).length && (type === "matrix" || type === "table")) field.columns = relabel(words(f.columns).slice(0, 30), before?.columns);
  for (const k of ["min", "max"] as const) if (typeof f[k] === "number") field[k] = f[k];
  if (HCA_KEYS.some((k) => k.key === f.hcaPrefill)) field.prefill = { source: "hca", value: f.hcaPrefill as string };
  return field;
}

/** `before` is the form being edited, if there is one. */
export function fromPlain(form: Loose<PlainForm>, before?: FormDefinition): FormDefinition {
  const oldPages = new Map((before?.pages ?? []).map((p) => [p.id, p]));
  const oldFields = new Map((before?.pages ?? []).flatMap((p) => p.fields).map((f) => [f.id, f]));
  const pages = objects(form.pages).map((p: Loose<PlainPage>): FormPage => {
    const old = oldPages.get(text(p.id) ?? "");
    oldPages.delete(old?.id ?? "");
    const page: FormPage = { ...(old ?? { id: newId("p_") }), fields: [] };
    for (const k of ["title", "description"] as const) {
      const v = text(p[k]);
      if (v) page[k] = v;
      else if (v === "") delete page[k];
    }
    page.fields = objects(p.fields).flatMap((f: Loose<PlainField>) => {
      const was = oldFields.get(text(f.id) ?? "");
      // Each question once: a repeated id is a new question.
      if (was) oldFields.delete(was.id);
      return toField(f, was) ?? [];
    });
    return page;
  });
  const [first, ...endings] = before?.endings ?? [];
  const title = text(form.endingTitle);
  const body = text(form.endingBody);
  const ending = { ...(first ?? { id: newId("e_"), title: "Thanks!" }), ...(title ? { title } : {}), ...(body !== undefined ? { body: body || undefined } : {}) };
  return { ...before, pages: pages.length ? pages : [{ id: newId("p_"), fields: [] }], endings: [ending, ...endings] };
}

/** A form the way an AI reads it. */
export const toPlain = (def: FormDefinition) => ({
  pages: def.pages.map((p) => ({
    id: p.id,
    ...(p.title ? { title: p.title } : {}),
    ...(p.description ? { description: p.description } : {}),
    ...(p.kind === "review" ? { note: "Shows people their answers before they submit. Keep it without questions." } : {}),
    fields: p.fields.map((f) => ({
      id: f.id,
      type: f.type,
      label: f.label,
      ...(f.help ? { help: f.help } : {}),
      ...(f.ref ? { ref: f.ref } : {}),
      ...(f.required ? { required: true } : {}),
      ...(f.placeholder ? { placeholder: f.placeholder } : {}),
      ...(f.options?.length ? { options: f.options.map((o) => o.label) } : {}),
      ...(f.columns?.length ? { columns: f.columns.map((o) => o.label) } : {}),
      ...(f.min !== undefined ? { min: f.min } : {}),
      ...(f.max !== undefined ? { max: f.max } : {}),
      ...(f.width ? { width: f.width } : {}),
      ...(f.showIf ? { note: "Only shown for some answers. Keep its id so that stays." } : {}),
    })),
  })),
  endingTitle: def.endings?.[0]?.title ?? "",
  endingBody: def.endings?.[0]?.body ?? "",
});

/** Questions that were in `before` and aren't anymore. */
export const droppedQuestions = (before: FormDefinition, after: FormDefinition) => {
  const kept = new Set(after.pages.flatMap((p) => p.fields).map((f) => f.id));
  return before.pages.flatMap((p) => p.fields).filter((f) => isInput(f.type) && !kept.has(f.id)).map((f) => stripMarkdown(f.label));
};
