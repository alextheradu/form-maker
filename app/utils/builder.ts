// Helpers for the editor: what rules can read, which operators fit, switching types and cloning.
import type { ConditionOp, FieldType, FormDefinition, FormField, FieldOption, Rule } from "#shared/forms/types";
import { HCA_KEYS } from "#shared/forms/types";
import { FIELDS, isInput, isUpload, newField, newId, takesOptions } from "#shared/forms/fields";

export type SourceKind = "choice" | "multi" | "number" | "text" | "date" | "presence";
export type RuleSource = { value: string; label: string; group: string; kind: SourceKind; options?: { id: string; label: string }[] };

export function kindOf(f: FormField): { kind: SourceKind; options?: { id: string; label: string }[] } {
  switch (f.type) {
    case "single_choice":
    case "dropdown":
      return { kind: "choice", options: (f.options ?? []).map((o) => ({ id: o.id, label: o.label })) };
    case "multi_choice":
    case "multi_select":
    case "ranking":
      return { kind: "multi", options: (f.options ?? []).map((o) => ({ id: o.id, label: o.label })) };
    case "consent":
      return f.options?.length ? { kind: "multi", options: f.options.map((o) => ({ id: o.id, label: o.label })) } : { kind: "presence" };
    case "yes_no":
      return { kind: "choice", options: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] };
    case "number":
    case "scale":
    case "rating":
    case "slider":
      return { kind: "number" };
    case "date":
    case "datetime":
      return { kind: "date" };
    case "social":
    case "submission_picker":
    case "record_picker":
    case "schedule":
    case "payment":
    case "date_range":
    case "location":
    case "table":
    case "audio":
    case "file":
    case "signature":
    case "matrix":
    case "address":
    case "availability":
      return { kind: "presence" };
    default:
      return { kind: "text" };
  }
}

export const OP_LABEL: Record<ConditionOp, string> = {
  equals: "is",
  not_equals: "is not",
  includes: "includes",
  not_includes: "doesn't include",
  answered: "is answered",
  not_answered: "is empty",
  contains: "contains",
  not_contains: "doesn't contain",
  starts_with: "starts with",
  gt: "is more than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
};

export function opsFor(kind: SourceKind): ConditionOp[] {
  switch (kind) {
    case "choice":
      return ["equals", "not_equals", "answered", "not_answered"];
    case "multi":
      return ["includes", "not_includes", "answered", "not_answered"];
    case "number":
      return ["equals", "not_equals", "gt", "gte", "lt", "lte", "answered", "not_answered"];
    case "date":
      return ["equals", "gt", "lt", "answered", "not_answered"];
    case "presence":
      return ["answered", "not_answered"];
    default:
      return ["equals", "not_equals", "contains", "not_contains", "starts_with", "answered", "not_answered"];
  }
}

export const opLabel = (op: ConditionOp, kind: SourceKind) => (kind === "date" ? ({ gt: "is after", lt: "is before" } as Record<string, string>)[op] ?? OP_LABEL[op] : OP_LABEL[op]);
export const opNeedsValue = (op: ConditionOp) => op !== "answered" && op !== "not_answered";

export const plain = (s: string) => s.replace(/\{\{\s*([^}]*?)\s*\}\}/g, "$1").replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim().replace(/^(.{70}).+$/, "$1…") || "Untitled";

/**
 * What a rule can read at a given spot: questions before it (and, for page jumps, on the page
 * itself), variables, the quiz score, Hack Club fields and link parameters.
 */
export function ruleSources(def: FormDefinition, at: { fieldId?: string; pageId?: string; includePage?: boolean; everything?: boolean }): RuleSource[] {
  const out: RuleSource[] = [];
  outer: for (const [pi, page] of def.pages.entries()) {
    if (!at.everything && at.pageId === page.id && !at.includePage) break;
    for (const f of page.fields) {
      if (!at.everything && at.fieldId === f.id) break outer;
      if (!isInput(f.type)) continue;
      out.push({ value: f.id, label: plain(f.label), group: page.title ? plain(page.title) : `Page ${pi + 1}`, ...kindOf(f) });
    }
    if (!at.everything && at.pageId === page.id) break;
  }
  for (const v of def.variables ?? []) out.push({ value: v.id, label: v.name, group: "Variables", kind: "number" });
  out.push({ value: "score", label: "Quiz score", group: "Variables", kind: "number" });
  out.push({
    value: "hca:verification_status",
    label: "Verification status",
    group: "Hack Club account",
    kind: "choice",
    options: [
      { id: "verified", label: "Verified" },
      { id: "pending", label: "Pending" },
      { id: "needs_submission", label: "Not submitted" },
      { id: "ineligible", label: "Ineligible" },
    ],
  });
  out.push({ value: "hca:ysws_eligible", label: "YSWS eligible", group: "Hack Club account", kind: "choice", options: [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] });
  for (const k of HCA_KEYS) if (!["verification_status", "ysws_eligible", "address"].includes(k.key)) out.push({ value: `hca:${k.key}`, label: k.label, group: "Hack Club account", kind: "text" });
  return out;
}

/** Changes a field's type, keeping what still makes sense. */
export function switchType(f: FormField, type: FieldType): FormField {
  const base = newField(type);
  const next: FormField = { ...base, id: f.id, label: f.label || base.label };
  if (f.help) next.help = f.help;
  if (f.width) next.width = f.width;
  if (f.hideLabel && !isInput(type)) next.hideLabel = f.hideLabel;
  if (f.showIf) next.showIf = f.showIf;
  if (isInput(type) && isInput(f.type)) {
    if (f.ref) next.ref = f.ref;
    if (f.required) next.required = true;
    if (f.placeholder) next.placeholder = f.placeholder;
    if (f.prefill && !isUpload(type)) next.prefill = f.prefill;
    if (f.scored) Object.assign(next, { scored: f.scored, rubric: f.rubric, weight: f.weight });
    if (f.identifying) next.identifying = true;
  }
  if (takesOptions(type) && takesOptions(f.type) && f.options?.length) next.options = f.options.map((o) => ({ ...o }));
  return next;
}

/** Same field with fresh ids (and a fresh ref), for duplicating. */
export function cloneField(f: FormField): FormField {
  const map = new Map<string, string>();
  const cloneOpts = (opts?: FieldOption[]) =>
    opts?.map((o) => {
      const id = newId("o_");
      map.set(o.id, id);
      return { ...o, id };
    });
  const copy: FormField = JSON.parse(JSON.stringify(f));
  copy.id = newId("f_");
  copy.options = cloneOpts(f.options);
  if (f.columns) copy.columns = cloneOpts(f.columns);
  if (!copy.options) delete copy.options;
  if (copy.correct) copy.correct = copy.correct.map((c) => map.get(c) ?? c);
  if (copy.ref) copy.ref = `${copy.ref}_copy`.slice(0, 32);
  return copy;
}

/** Every ref in use, for uniqueness hints. */
export function refsIn(def: FormDefinition, exceptId?: string) {
  return new Set(def.pages.flatMap((p) => p.fields).filter((f) => f.id !== exceptId && f.ref).map((f) => f.ref!));
}

/** Tokens for {{piping}} menus. */
export function pipeTokens(def: FormDefinition): { token: string; label: string; group: string }[] {
  const out: { token: string; label: string; group: string }[] = [];
  for (const f of def.pages.flatMap((p) => p.fields)) if (isInput(f.type) && f.ref) out.push({ token: `{{${f.ref}}}`, label: plain(f.label), group: "Answers" });
  for (const v of def.variables ?? []) out.push({ token: `{{v.${v.name}}}`, label: v.name, group: "Variables" });
  out.push({ token: "{{score}}", label: "Quiz score", group: "Variables" });
  for (const k of ["first_name", "name", "email", "slack_id"]) out.push({ token: `{{hca.${k}}}`, label: HCA_KEYS.find((x) => x.key === k)!.label, group: "Hack Club account" });
  return out;
}

export const fieldLabel = (f: FormField) => (isInput(f.type) || ["statement", "heading", "banner", "section"].includes(f.type) ? plain(f.label) : FIELDS[f.type].label);

export async function uploadAsset(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await api<{ url: string }>("/api/assets", { method: "POST", body: fd });
  return res.url;
}

export const pageName = (def: FormDefinition, id: string) => {
  const i = def.pages.findIndex((p) => p.id === id);
  return i === -1 ? "Missing page" : def.pages[i]!.title ? plain(def.pages[i]!.title!) : def.pages[i]!.kind === "review" ? "Review" : `Page ${i + 1}`;
};

/** "Email is answered and Score is more than 3" */
export function describeRule(def: FormDefinition, rule: Rule | undefined): string {
  const sources = new Map(ruleSources(def, { everything: true }).map((s) => [s.value, s]));
  const parts = (rule?.conditions ?? []).map((c) => {
    const src = sources.get(c.source);
    if (!src) return "a missing question";
    const value = src.options?.find((o) => o.id === c.value)?.label ?? c.value;
    return `${src.label} ${opLabel(c.op, src.kind)}${opNeedsValue(c.op) ? ` ${value || "…"}` : ""}`;
  });
  return parts.join(rule?.match === "any" ? " or " : " and ");
}
