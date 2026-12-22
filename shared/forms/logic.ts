// The form engine: which pages and questions someone sees, where Next goes, calculations, piping,
// validation and cleanup of builder input. Pure; the browser and the server run the same code.

import { runFormula, type CalcValue } from "./calc";
import { displayAnswer, FIELDS, hasOptions, isInput, isMulti, isUpload, newId, refFromLabel, safeRegex, TABLE_ROWS_MAX, takesOptions, type FieldCtx } from "./fields";
import { CURRENCIES } from "./money";
import { defaultSchedule, type ScheduleConfig } from "./schedule";
import { SOCIALS } from "./social";
import { isTimeZone } from "./time";
import {
  ACCESS_MODES,
  CONDITION_OPS,
  DEFAULT_LABELS,
  DEFAULT_SETTINGS,
  FIELD_TYPES,
  FIELD_WIDTHS,
  HCA_KEYS,
  OTHER_PREFIX,
  TABLE_COLUMN_KINDS,
  WEBHOOK_EVENTS,
  type AnswerValue,
  type Answers,
  type Condition,
  type Ending,
  type FieldOption,
  type FormDefinition,
  type FormField,
  type FormPage,
  type FormSettings,
  type Jump,
  type PaymentConfig,
  type PickerSource,
  type Respondent,
  type Rule,
  type Variable,
} from "./types";

export const allFields = (def: FormDefinition) => def.pages.flatMap((p) => p.fields);

export const empty = (v: unknown) =>
  v === null || v === undefined || v === "" || v === false || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** Everything a rule, formula or {{piping}} can read. */
export type Env = {
  def: FormDefinition;
  /** Only answers to questions the person can currently see. */
  answers: Answers;
  respondent: Respondent;
  url: Record<string, string>;
  variables: Record<string, CalcValue>;
  score: number;
};

export function makeEnv(def: FormDefinition, answers: Answers, respondent: Respondent, url: Record<string, string> = {}): Env {
  const env: Env = { def, answers, respondent, url, variables: {}, score: 0 };
  env.score = quizScore(def, answers);
  computeVariables(env);
  return env;
}

// ---------- quiz score ----------

function isCorrect(field: FormField, value: AnswerValue | undefined): boolean {
  if (!field.correct?.length || empty(value)) return false;
  const key = field.correct;
  if (isMulti(field.type)) {
    const picks = Array.isArray(value) ? value : [];
    return picks.length === key.length && key.every((k) => picks.includes(k));
  }
  if (field.type === "short_text") return key.some((k) => k.trim().toLowerCase() === String(value).trim().toLowerCase());
  if (field.type === "number") return key.some((k) => Number(k) === Number(value));
  return key.includes(String(value));
}

/** Option points for every pick, plus one per question answered correctly. */
export function quizScore(def: FormDefinition, answers: Answers): number {
  let score = 0;
  for (const f of allFields(def)) {
    const v = answers[f.id];
    if (empty(v)) continue;
    if (f.options?.some((o) => o.points)) {
      const picks = Array.isArray(v) ? v : [v];
      for (const p of picks) score += f.options.find((o) => o.id === p)?.points ?? 0;
    }
    if (isCorrect(f, v)) score += 1;
  }
  return Math.round(score * 100) / 100;
}

export function maxQuizScore(def: FormDefinition): number {
  let max = 0;
  for (const f of allFields(def)) {
    const pts = (f.options ?? []).map((o) => o.points ?? 0).filter((p) => p > 0);
    if (pts.length) max += isMulti(f.type) ? pts.reduce((a, b) => a + b, 0) : Math.max(...pts);
    if (f.correct?.length) max += 1;
  }
  return max;
}

// ---------- values ----------

/** What a formula sees for an answer: labels for choices, numbers for numbers. */
function calcValue(field: FormField, v: AnswerValue | undefined): CalcValue {
  if (v === undefined || v === null) return null;
  const label = (id: string) => (id.startsWith(OTHER_PREFIX) ? id.slice(OTHER_PREFIX.length) : (field.options?.find((o) => o.id === id)?.label ?? id));
  if (field.type === "single_choice" || field.type === "dropdown") return label(String(v));
  if (isMulti(field.type) || field.type === "ranking" || field.type === "consent") return Array.isArray(v) ? v.map(label) : v === true;
  if (field.type === "yes_no") return v === "yes";
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v;
  if (Array.isArray(v)) return v;
  return displayAnswer(field, v);
}

function computeVariables(env: Env) {
  const byRef = new Map<string, FormField>();
  for (const f of allFields(env.def)) if (f.ref) byRef.set(f.ref, f);
  const vars = env.def.variables ?? [];
  const byName = new Map(vars.map((v) => [v.name, v]));
  const resolving = new Set<string>();
  const lookup = (name: string): CalcValue => {
    if (name === "score") return env.score;
    if (name in env.variables) return env.variables[name] ?? null;
    const variable = byName.get(name);
    if (variable) {
      if (resolving.has(name)) return null; // circular
      resolving.add(name);
      const value = runFormula(variable.formula, lookup);
      resolving.delete(name);
      env.variables[name] = value;
      return value;
    }
    const field = byRef.get(name);
    if (field) return calcValue(field, env.answers[field.id]);
    if (name.startsWith("hca.")) return env.respondent.hca[name.slice(4) as keyof Respondent["hca"]] as CalcValue ?? null;
    if (name.startsWith("url.")) return env.url[name.slice(4)] ?? null;
    return null;
  };
  for (const v of vars) lookup(v.name);
}

/** The value a condition reads. */
export function sourceValue(source: string, env: Env): unknown {
  if (source === "score") return env.score;
  if (source.startsWith("hca:")) return env.respondent.hca[source.slice(4) as keyof Respondent["hca"]] ?? null;
  if (source.startsWith("url:")) return env.url[source.slice(4)] ?? null;
  if (source.startsWith("v_")) {
    const variable = env.def.variables?.find((v) => v.id === source);
    return variable ? (env.variables[variable.name] ?? null) : null;
  }
  return env.answers[source];
}

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();

export function conditionHolds(c: Condition, env: Env): boolean {
  const v = sourceValue(c.source, env);
  const want = c.value ?? "";
  switch (c.op) {
    case "answered":
      return !empty(v);
    case "not_answered":
      return empty(v);
    case "equals":
      if (Array.isArray(v)) return v.length === 1 && v[0] === want;
      if (typeof v === "number") return v === Number(want);
      if (typeof v === "boolean") return v === (lower(want) === "true" || lower(want) === "yes");
      return lower(v) === lower(want);
    case "not_equals":
      if (Array.isArray(v)) return !(v.length === 1 && v[0] === want);
      if (typeof v === "number") return v !== Number(want);
      if (typeof v === "boolean") return v !== (lower(want) === "true" || lower(want) === "yes");
      return lower(v) !== lower(want);
    case "includes":
      return Array.isArray(v) ? v.includes(want) : lower(v) === lower(want);
    case "not_includes":
      return Array.isArray(v) ? !v.includes(want) : lower(v) !== lower(want);
    case "contains":
      return lower(Array.isArray(v) ? v.join(" ") : v).includes(lower(want));
    case "not_contains":
      return !lower(Array.isArray(v) ? v.join(" ") : v).includes(lower(want));
    case "starts_with":
      return lower(v).startsWith(lower(want));
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      if (empty(v)) return false;
      // Dates compare as text (YYYY-MM-DD sorts correctly); everything else as numbers.
      const isDate = typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
      const a = isDate ? v : Number(Array.isArray(v) ? v.length : v);
      const b = isDate ? want : Number(want);
      if (!isDate && (!Number.isFinite(a as number) || !Number.isFinite(b as number))) return false;
      if (c.op === "gt") return a > b;
      if (c.op === "gte") return a >= b;
      if (c.op === "lt") return a < b;
      return a <= b;
    }
  }
  return false;
}

export function ruleHolds(rule: Rule | undefined, env: Env): boolean {
  if (!rule?.conditions?.length) return true;
  return rule.match === "any" ? rule.conditions.some((c) => conditionHolds(c, env)) : rule.conditions.every((c) => conditionHolds(c, env));
}

// ---------- the path through the form ----------

export type PathStep = { page: FormPage; fields: FormField[] };
export type Walk = {
  /** Pages the person goes through with these answers, in order. */
  steps: PathStep[];
  /** Answers to questions on the path that are visible. Hidden questions' answers are left out. */
  visible: Answers;
  /** Ending picked by a jump, if any. */
  jumpEnding: string | null;
  env: Env;
};

/**
 * Follows the form the way the person would with these answers: skipping hidden pages, taking
 * jumps, and only letting rules read answers to questions that are themselves visible, so hiding a
 * question also hides everything that depended on it. Jumps only go forward, so there are no loops.
 */
export function walk(def: FormDefinition, answers: Answers, respondent: Respondent, url: Record<string, string> = {}): Walk {
  const seen: Answers = {};
  const steps: PathStep[] = [];
  let jumpEnding: string | null = null;
  let env = makeEnv(def, seen, respondent, url);
  let i = 0;
  while (i < def.pages.length) {
    const page = def.pages[i]!;
    if (!ruleHolds(page.showIf, env)) {
      i++;
      continue;
    }
    const fields: FormField[] = [];
    for (const field of page.fields) {
      if (!ruleHolds(field.showIf, env)) continue;
      fields.push(field);
      if (isInput(field.type) && field.id in answers) {
        seen[field.id] = answers[field.id]!;
        env = makeEnv(def, seen, respondent, url);
      }
    }
    steps.push({ page, fields });
    const target = nextTarget(def, i, page.jumps, env);
    if (target.ending !== undefined) {
      jumpEnding = target.ending;
      break;
    }
    i = target.index;
  }
  return { steps, visible: seen, jumpEnding, env };
}

function nextTarget(def: FormDefinition, i: number, jumps: Jump[] | undefined, env: Env): { index: number; ending?: string | null } {
  for (const j of jumps ?? []) {
    if (!ruleHolds(j, env)) continue;
    if (j.to === "submit") return { index: def.pages.length, ending: null };
    if (j.to.startsWith("end:")) return { index: def.pages.length, ending: j.to.slice(4) };
    const t = def.pages.findIndex((p) => p.id === j.to);
    if (t > i) return { index: t };
  }
  return { index: i + 1 };
}

/** The ending to show: the one a jump picked, else the first whose rule holds, else the first without a rule. */
export function pickEnding(def: FormDefinition, w: Pick<Walk, "jumpEnding" | "env">): Ending | null {
  const endings = def.endings ?? [];
  if (w.jumpEnding) {
    const e = endings.find((x) => x.id === w.jumpEnding);
    if (e) return e;
  }
  return endings.find((e) => e.showIf?.conditions?.length && ruleHolds(e.showIf, w.env)) ?? endings.find((e) => !e.showIf?.conditions?.length) ?? null;
}

// ---------- validation ----------

/** What a payment field charges, in whole currency units. Zero or less means there's nothing to pay. */
export function paymentAmount(field: FormField, env: Env): number {
  const p = field.payment;
  if (!p?.variable) return p?.amount ?? 0;
  const name = env.def.variables?.find((v) => v.id === p.variable)?.name;
  const value = Number(name ? env.variables[name] : 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export const mustAnswer = (field: FormField, env: Env) => !!field.required && (field.type !== "payment" || paymentAmount(field, env) > 0);
export const missingMessage = (field: FormField) => ({ consent: "Tick this to continue", payment: "Add your card to continue", schedule: "Pick a time" })[field.type as string] ?? "This question is required";

/** Answers as they may be stored: passwords never are. `entered` keeps a mark that there was one. */
export function withoutPasswords(def: FormDefinition, answers: Answers, entered = false): Answers {
  const out = { ...answers };
  for (const f of allFields(def)) {
    if (f.type !== "password" || out[f.id] === undefined) continue;
    if (entered) out[f.id] = true;
    else delete out[f.id];
  }
  return out;
}

export type ValidationResult = { answers: Answers; errors: Record<string, string> };

/**
 * Validates the visible questions and drops answers to hidden ones. With `onlyPage`, reports errors
 * for just that page (for the Next button); otherwise everything (for submit).
 */
export function validateAnswers(
  def: FormDefinition,
  raw: Answers,
  respondent: Respondent,
  url: Record<string, string> = {},
  ctx: FieldCtx = {},
  onlyPage?: string,
): ValidationResult & { walk: Walk } {
  const w = walk(def, raw, respondent, url);
  const answers: Answers = {};
  const errors: Record<string, string> = {};
  for (const { page, fields } of w.steps) {
    const report = !onlyPage || onlyPage === page.id;
    for (const field of fields) {
      if (!isInput(field.type)) continue;
      const value = raw[field.id];
      const checked = value === undefined ? { value: null } : FIELDS[field.type].validate(value, field, ctx);
      if ("error" in checked) {
        if (report) errors[field.id] = checked.error;
        continue;
      }
      if (checked.value === null) {
        if (mustAnswer(field, w.env) && report && !(ctx.skipPayments && field.type === "payment")) errors[field.id] = missingMessage(field);
        continue;
      }
      answers[field.id] = checked.value;
    }
  }
  return { answers, errors, walk: w };
}

/** Keeps raw in-progress answers to known fields with sane sizes, so drafts can't grow without bound. */
export function pruneDraft(def: FormDefinition, raw: unknown): Answers {
  if (!raw || typeof raw !== "object") return {};
  const fields = new Map(allFields(def).map((f) => [f.id, f]));
  const out: Answers = {};
  const clip = (s: string) => s.slice(0, 50000);
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!fields.has(k) || fields.get(k)!.type === "password") continue;
    if (["submission_picker", "record_picker", "schedule", "payment"].includes(fields.get(k)!.type)) {
      const field = fields.get(k)!;
      const checked = FIELDS[field.type].validate(v, field, {});
      if ("value" in checked && checked.value !== null) out[k] = checked.value;
      continue;
    }
    if (fields.get(k)!.type === "table") {
      const rows = (v as { rows?: unknown } | null)?.rows;
      if (Array.isArray(rows)) out[k] = { rows: rows.slice(0, TABLE_ROWS_MAX).map((r) => Object.fromEntries(Object.entries((r ?? {}) as object).slice(0, 30).map(([c, cell]) => [c.slice(0, 64), String(cell ?? "").slice(0, 1000)]))) };
      continue;
    }
    if (typeof v === "string") out[k] = clip(v);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === "string").slice(0, 200).map((x) => x.slice(0, 500));
    else if (v && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const [kk, vv] of Object.entries(v as Record<string, unknown>).slice(0, 100)) {
        if (typeof vv === "string") o[kk.slice(0, 64)] = vv.slice(0, 500);
        else if (typeof vv === "number" && Number.isFinite(vv)) o[kk.slice(0, 64)] = vv;
        else if (Array.isArray(vv)) o[kk.slice(0, 64)] = vv.filter((x): x is string => typeof x === "string").slice(0, 50).map((x) => x.slice(0, 64));
      }
      out[k] = o;
    }
  }
  return out;
}

// ---------- prefill ----------

/** Starting answers from the link, Hack Club identity and defaults. Locked ones win over anything typed. */
export function prefillAnswers(def: FormDefinition, respondent: Respondent, url: Record<string, string>): { answers: Answers; locked: Set<string> } {
  const answers: Answers = {};
  const locked = new Set<string>();
  for (const f of allFields(def)) {
    if (!isInput(f.type)) continue;
    let v: AnswerValue | undefined;
    const p = f.prefill;
    if (p?.source === "url") v = coercePrefill(f, url[p.value]);
    else if (p?.source === "hca") {
      if (f.type === "address" && p.value === "address") v = (respondent.hca.addressValue as Record<string, unknown> | undefined) ?? undefined;
      else v = coercePrefill(f, respondent.hca[p.value as keyof Respondent["hca"]] as string | undefined);
    } else if (p?.source === "default") v = coercePrefill(f, p.value);
    // Anyone can prefill by ref, like Fillout: ?email=a@b.c
    if (v === undefined && f.ref && url[f.ref] !== undefined && f.type !== "hidden") v = coercePrefill(f, url[f.ref]);
    if (v === undefined || v === null || v === "") continue;
    answers[f.id] = v;
    if (p?.locked && p.source !== "url") locked.add(f.id);
    if (f.type === "hidden") locked.add(f.id);
  }
  return { answers, locked };
}

function coercePrefill(f: FormField, raw: string | undefined): AnswerValue | undefined {
  if (raw === undefined || raw === null) return undefined;
  const s = String(raw);
  if (!s) return undefined;
  const byLabel = (label: string) => f.options?.find((o) => o.id === label || o.label.toLowerCase() === label.trim().toLowerCase())?.id;
  switch (f.type) {
    case "single_choice":
    case "dropdown":
      return byLabel(s);
    case "multi_choice":
    case "multi_select":
      return s.split(",").map(byLabel).filter((x): x is string => !!x);
    case "number":
    case "scale":
    case "rating":
    case "slider": {
      const n = Number(s);
      return Number.isFinite(n) ? n : undefined;
    }
    case "yes_no":
      return ["yes", "true", "1"].includes(s.toLowerCase()) ? "yes" : ["no", "false", "0"].includes(s.toLowerCase()) ? "no" : undefined;
    case "social":
    case "password":
    case "submission_picker":
    case "record_picker":
    case "schedule":
    case "payment":
      return undefined;
    case "consent":
      return ["yes", "true", "1"].includes(s.toLowerCase()) && !f.options?.length ? true : undefined;
    case "table":
    case "location":
    case "date_range":
    case "file":
    case "signature":
    case "audio":
    case "matrix":
    case "ranking":
    case "availability":
      return undefined;
    default:
      return s.slice(0, 2000);
  }
}

// ---------- piping ----------

const PIPE = /\{\{\s*([A-Za-z0-9_.:-]+)\s*\}\}/g;

/**
 * Fills {{ref}}, {{v.name}}, {{score}}, {{hca.first_name}} and {{url.param}}. Unknown names become
 * empty. With `encode`, values are URL-encoded (for redirect links).
 */
export function interpolate(text: string | undefined, env: Env, opts: { encode?: boolean } = {}): string {
  if (!text) return "";
  if (!text.includes("{{")) return text;
  const fields = allFields(env.def);
  return text.replace(PIPE, (_m, name: string) => {
    let v = "";
    if (name === "score") v = String(env.score);
    else if (name.startsWith("v.")) v = formatCalc(env.variables[name.slice(2)]);
    else if (name.startsWith("hca.")) v = String(env.respondent.hca[name.slice(4) as keyof Respondent["hca"]] ?? "");
    else if (name.startsWith("url.")) v = env.url[name.slice(4)] ?? "";
    else {
      const f = fields.find((x) => x.ref === name || x.id === name);
      if (f) v = displayAnswer(f, env.answers[f.id]);
      else if (name in env.variables) v = formatCalc(env.variables[name]);
    }
    return opts.encode ? encodeURIComponent(v) : v;
  });
}

function formatCalc(v: CalcValue | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  if (Array.isArray(v)) return v.map((x) => formatCalc(x)).join(", ");
  return String(v);
}

// ---------- builder input cleanup ----------

const LIMITS = { pages: 50, fields: 300, options: 200, label: 1000, help: 5000, option: 300, endings: 20, variables: 50 };

const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const ID = /^[a-z]_[a-z0-9]{1,24}$/;
const cleanId = (v: unknown) => (typeof v === "string" && ID.test(v) ? v : null);
const pickOne = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => ((allowed as readonly string[]).includes(v as string) ? (v as T) : undefined);
const safeUrl = (v: unknown) => {
  const u = s(v, 2000)?.trim();
  if (!u) return undefined;
  if (u.startsWith("/")) return u; // our own uploads
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:" ? u : undefined;
  } catch {
    return undefined;
  }
};

const SOURCE = /^(f_[a-z0-9]{1,24}|v_[a-z0-9]{1,24}|score|hca:[a-z_]{1,32}|url:[A-Za-z0-9_.-]{1,64})$/;

export function cleanRule(v: unknown): Rule | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Partial<Rule>;
  const conditions = (Array.isArray(r.conditions) ? r.conditions : []).slice(0, 20).flatMap((c) => {
    const source = typeof c?.source === "string" && SOURCE.test(c.source) ? c.source : null;
    const op = pickOne(c?.op, CONDITION_OPS);
    return source && op ? [{ source, op, ...(typeof c.value === "string" ? { value: c.value.slice(0, 500) } : {}) }] : [];
  });
  if (!conditions.length) return undefined;
  return { match: r.match === "any" ? "any" : "all", conditions };
}

function cleanOptions(v: unknown, seenIds: Set<string>): FieldOption[] {
  const out: FieldOption[] = [];
  for (const o of (Array.isArray(v) ? v : []).slice(0, LIMITS.options)) {
    const id = cleanId((o as FieldOption)?.id) ?? newId("o_");
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const opt: FieldOption = { id, label: s((o as FieldOption).label, LIMITS.option)?.trim() || "Option" };
    const image = safeUrl((o as FieldOption).image);
    if (image) opt.image = image;
    const points = n((o as FieldOption).points);
    if (points !== undefined && points !== 0) opt.points = Math.max(-1000, Math.min(1000, points));
    out.push(opt);
  }
  return out;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const AIRTABLE_ID = /^(app|tbl|fld)[A-Za-z0-9]{8,24}$/;

function cleanPicker(v: unknown, type: FormField["type"]): PickerSource | undefined {
  const p = (v ?? {}) as Record<string, unknown>;
  const label = String(p.labelField ?? "");
  const detail = String(p.detailField ?? "");
  if (type === "submission_picker") {
    if (!UUID.test(String(p.formId)) || !cleanId(label)) return undefined;
    return { from: "form", formId: String(p.formId), labelField: label, ...(cleanId(detail) ? { detailField: detail } : {}), ...(p.acceptedOnly === true ? { acceptedOnly: true } : {}) };
  }
  const labelName = s(p.labelName, 200);
  if (!UUID.test(String(p.connectionId)) || ![p.baseId, p.tableId, label].every((x) => AIRTABLE_ID.test(String(x))) || !labelName) return undefined;
  return { from: "airtable", connectionId: String(p.connectionId), baseId: String(p.baseId), tableId: String(p.tableId), labelField: label, labelName, ...(AIRTABLE_ID.test(detail) ? { detailField: detail } : {}) };
}

function cleanSchedule(v: unknown): ScheduleConfig {
  const c = (v ?? {}) as Partial<ScheduleConfig>;
  const d = defaultSchedule();
  const whole = (x: unknown, fallback: number, min: number, max: number) => Math.max(min, Math.min(max, Math.trunc(n(x) ?? fallback)));
  const time = /^([01]\d|2[0-4]):[0-5]\d$/;
  const hours: ScheduleConfig["hours"] = {};
  for (const day of [0, 1, 2, 3, 4, 5, 6] as const) {
    const h = c.hours?.[day];
    if (Array.isArray(h) && time.test(h[0]) && time.test(h[1]) && h[0] < h[1] && h[1] <= "24:00") hours[day] = [h[0], h[1]];
  }
  const location = s(c.location, 300)?.trim();
  return {
    duration: whole(c.duration, d.duration, 5, 480),
    buffer: whole(c.buffer, d.buffer, 0, 240),
    notice: whole(c.notice, d.notice, 0, 720),
    days: whole(c.days, d.days, 1, 180),
    capacity: whole(c.capacity, d.capacity, 1, 1000),
    timezone: isTimeZone(String(c.timezone)) ? String(c.timezone) : d.timezone,
    hours: c.hours ? hours : d.hours,
    ...(location ? { location } : {}),
    ...(UUID.test(String(c.calendarId)) ? { calendarId: c.calendarId } : {}),
  };
}

function cleanField(f: Record<string, unknown>, id: string, type: FormField["type"], refs: Set<string>): FormField {
  const field: FormField = { id, type, label: s(f.label, LIMITS.label)?.trim() || (isInput(type) ? "Untitled question" : "") };
  const help = s(f.help, LIMITS.help);
  if (help) field.help = help;
  let ref = s(f.ref, 40)?.trim();
  if (ref) ref = refFromLabel(ref);
  if (isInput(type)) {
    let base = ref || refFromLabel(field.label);
    let candidate = base;
    for (let i = 2; refs.has(candidate); i++) candidate = `${base}_${i}`;
    refs.add(candidate);
    field.ref = candidate;
  }
  if (f.required === true && isInput(type) && type !== "hidden") field.required = true;
  if (f.hideLabel === true) field.hideLabel = true;
  const placeholder = s(f.placeholder, 200);
  if (placeholder) field.placeholder = placeholder;
  const width = pickOne(f.width, FIELD_WIDTHS);
  if (width && width !== "full") field.width = width;

  if (type === "url" && f.multiple === true) field.multiple = true;
  if (takesOptions(type)) {
    const seen = new Set<string>();
    field.options = cleanOptions(f.options, seen);
    if (type === "matrix") field.columns = cleanOptions(f.columns, seen);
    if (f.allowOther === true && (type === "single_choice" || type === "multi_choice")) field.allowOther = true;
    if (type === "consent" && !field.options.length) delete field.options;
    if (f.randomize === true && hasOptions(type)) field.randomize = true;
    if (f.multiPerRow === true && type === "matrix") field.multiPerRow = true;
    if (f.searchable === true && type === "dropdown") field.searchable = true;
  }
  if (type === "table") {
    field.columns = cleanOptions(f.columns, new Set()).slice(0, 12);
    for (const c of field.columns) {
      const raw = (f.columns as FieldOption[]).find((x) => x?.id === c.id);
      c.kind = pickOne(raw?.kind, TABLE_COLUMN_KINDS) ?? "text";
      if (c.kind === "select") c.choices = (Array.isArray(raw?.choices) ? raw.choices : []).filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 100).map((x) => x.trim().slice(0, 200));
    }
  }
  if (type === "consent" && !field.options && f.toggle === true) field.toggle = true;
  if (type === "single_choice" || type === "multi_choice") {
    const style = pickOne(f.choiceStyle, ["list", "buttons", "cards", "pills"] as const);
    if (style && style !== "list") field.choiceStyle = style;
    const cols = n(f.choiceColumns);
    if (cols && cols >= 1 && cols <= 4) field.choiceColumns = Math.trunc(cols);
  }
  for (const k of ["min", "max", "step"] as const) {
    const v = n(f[k]);
    if (v !== undefined) field[k] = v;
  }
  for (const k of ["minLabel", "maxLabel", "patternMessage", "prefix", "suffix", "alt"] as const) {
    const v = s(f[k], 200);
    if (v) field[k] = v;
  }
  if (type === "rating") field.icon = pickOne(f.icon, ["star", "heart", "thumb", "number"] as const) ?? "star";
  if (type === "short_text") {
    const pattern = s(f.pattern, 500);
    if (pattern && safeRegex(pattern)) field.pattern = pattern;
  }
  if (type === "date" || type === "datetime" || type === "date_range") {
    for (const k of ["minDate", "maxDate"] as const) {
      const v = s(f[k], 10);
      if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) field[k] = v;
    }
  }
  if (type === "file") {
    field.accept = (s(f.accept, 300) ?? "").replace(/[^A-Za-z0-9/*.,+\- ]/g, "");
    const size = n(f.maxSizeMb);
    field.maxSizeMb = size && size > 0 ? Math.min(size, 100) : 10;
    if (!field.max || field.max < 1) field.max = 1;
    field.max = Math.min(20, Math.trunc(field.max));
  }
  if (type === "address") {
    const p = (f.addressParts ?? {}) as Record<string, unknown>;
    field.addressParts = { line2: p.line2 === true, state: p.state === true, postal: p.postal === true, country: p.country === true };
  }
  if (type === "image_block" || type === "video" || type === "pdf") {
    const src = safeUrl(f.src);
    if (src) field.src = src;
  }
  if (type === "statement" || type === "heading") field.size = pickOne(f.size, ["sm", "md", "lg", "xl"] as const) ?? (type === "heading" ? "lg" : "md");
  if (type === "statement" || type === "heading" || type === "image_block") {
    const align = pickOne(f.align, ["left", "center", "right"] as const);
    if (align && align !== "left") field.align = align;
  }
  if (type === "banner") field.tone = pickOne(f.tone, ["info", "success", "warning", "error"] as const) ?? "info";
  if (type === "html") field.html = s(f.html, 50000) ?? "";
  if (type === "social") field.platforms = [...new Set((Array.isArray(f.platforms) ? f.platforms : []).filter((k): k is string => SOCIALS.some((x) => x.key === k)))];
  if (type === "password") {
    const secret = s(f.secret, 200);
    if (secret) field.secret = secret;
  }
  if (type === "section" && f.collapsed === true) field.collapsed = true;
  if (type === "submission_picker" || type === "record_picker") {
    const picker = cleanPicker(f.picker, type);
    if (picker) field.picker = picker;
    if (field.max !== undefined) field.max = Math.max(1, Math.min(50, Math.trunc(field.max)));
  }
  if (type === "schedule") field.schedule = cleanSchedule(f.schedule);
  if (type === "payment") {
    const p = (f.payment ?? {}) as Partial<PaymentConfig>;
    const amount = n(p.amount);
    field.payment = {
      currency: pickOne(p.currency, CURRENCIES) ?? "usd",
      ...(UUID.test(String(p.connectionId)) ? { connectionId: p.connectionId } : {}),
      ...(cleanId(p.variable) ? { variable: p.variable } : { amount: amount !== undefined ? Math.max(0, Math.min(100_000, amount)) : 0 }),
    };
  }
  if (type === "html" || type === "pdf") field.height = Math.max(40, Math.min(2000, Math.trunc(n(f.height) ?? 400)));

  const pf = f.prefill as FormField["prefill"] | undefined;
  if (pf && isInput(type) && !isUpload(type)) {
    const source = pickOne(pf.source, ["url", "hca", "default"] as const);
    const value = s(pf.value, 500)?.trim();
    const hcaOk = source !== "hca" || HCA_KEYS.some((k) => k.key === value);
    if (source && value && hcaOk) field.prefill = { source, value, ...(pf.locked === true ? { locked: true } : {}) };
  }
  const showIf = cleanRule(f.showIf);
  if (showIf) field.showIf = showIf;

  if (f.scored === true && isInput(type)) {
    field.scored = true;
    const rubric = s(f.rubric, LIMITS.help)?.trim();
    if (rubric) field.rubric = rubric;
    const weight = n(f.weight);
    if (weight !== undefined && Number.isInteger(weight) && weight >= 2 && weight <= 3) field.weight = weight;
  }
  if (f.identifying === true && isInput(type)) field.identifying = true;
  if (Array.isArray(f.correct)) {
    const correct = f.correct.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 300)).slice(0, 50);
    if (correct.length) field.correct = correct;
  }
  return field;
}

/** Trusts nothing from the builder: rebuilds the definition from known keys with size caps. */
export function sanitizeDefinition(raw: unknown): FormDefinition {
  const r = (raw ?? {}) as Partial<FormDefinition>;
  const pagesIn = Array.isArray(r.pages) ? r.pages : [];
  const usedIds = new Set<string>();
  const refs = new Set<string>();
  let fieldCount = 0;
  const pages: FormPage[] = [];
  for (const p of pagesIn.slice(0, LIMITS.pages)) {
    const pageId = cleanId(p?.id);
    if (!pageId || usedIds.has(pageId)) continue;
    usedIds.add(pageId);
    const fields: FormField[] = [];
    for (const f of Array.isArray(p.fields) ? p.fields : []) {
      if (fieldCount >= LIMITS.fields) break;
      const fieldId = cleanId(f?.id);
      const type = pickOne(f?.type, FIELD_TYPES);
      if (!fieldId || !type || usedIds.has(fieldId)) continue;
      usedIds.add(fieldId);
      fieldCount++;
      fields.push(cleanField(f as unknown as Record<string, unknown>, fieldId, type, refs));
    }
    const page: FormPage = { id: pageId, fields: p.kind === "review" ? [] : fields };
    if (p.kind === "review") page.kind = "review";
    const title = s(p.title, 300);
    if (title) page.title = title;
    const description = s(p.description, LIMITS.help);
    if (description) page.description = description;
    const nextLabel = s(p.nextLabel, 60)?.trim();
    if (nextLabel) page.nextLabel = nextLabel;
    const image = safeUrl(p.image);
    if (image) page.image = image;
    const showIf = cleanRule(p.showIf);
    if (showIf) page.showIf = showIf;
    const jumps = (Array.isArray(p.jumps) ? p.jumps : []).slice(0, 20).flatMap((j) => {
      const rule = cleanRule(j);
      const to = typeof j?.to === "string" && (j.to === "submit" || /^(end:)?[a-z]_[a-z0-9]{1,24}$/.test(j.to)) ? j.to : null;
      // A jump without conditions always applies (an unconditional "go to").
      return to ? [{ ...(rule ?? { match: "all" as const, conditions: [] }), to }] : [];
    });
    if (jumps.length) page.jumps = jumps;
    pages.push(page);
  }
  if (!pages.length) pages.push({ id: "p_main", fields: [] });

  const endings: Ending[] = [];
  for (const e of (Array.isArray(r.endings) ? r.endings : []).slice(0, LIMITS.endings)) {
    const id = cleanId(e?.id);
    if (!id || usedIds.has(id)) continue;
    usedIds.add(id);
    const ending: Ending = { id, title: s(e.title, 300)?.trim() || "Thanks!" };
    const body = s(e.body, LIMITS.help);
    if (body) ending.body = body;
    const image = safeUrl(e.image);
    if (image) ending.image = image;
    const showIf = cleanRule(e.showIf);
    if (showIf) ending.showIf = showIf;
    const redirect = s(e.redirectUrl, 2000)?.trim();
    if (redirect && /^(https?:\/\/|\/|\{\{)/.test(redirect)) ending.redirectUrl = redirect;
    const delay = n(e.redirectDelay);
    if (delay !== undefined) ending.redirectDelay = Math.max(0, Math.min(60, Math.trunc(delay)));
    const buttonLabel = s(e.buttonLabel, 60)?.trim();
    if (buttonLabel) ending.buttonLabel = buttonLabel;
    const buttonUrl = safeUrl(e.buttonUrl);
    if (buttonUrl) ending.buttonUrl = buttonUrl;
    if (e.showScore === true) ending.showScore = true;
    if (e.showPdf === true) ending.showPdf = true;
    endings.push(ending);
  }

  const variables: Variable[] = [];
  const names = new Set<string>();
  for (const v of (Array.isArray(r.variables) ? r.variables : []).slice(0, LIMITS.variables)) {
    const id = cleanId(v?.id);
    const name = s(v?.name, 40)?.trim().replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "_$1");
    if (!id || !name || names.has(name) || usedIds.has(id) || name === "score") continue;
    usedIds.add(id);
    names.add(name);
    variables.push({ id, name, formula: s(v.formula, 2000) ?? "" });
  }

  const def: FormDefinition = { pages };
  if (endings.length) def.endings = endings;
  if (variables.length) def.variables = variables;
  const w = r.welcome;
  if (w && typeof w === "object") {
    def.welcome = {
      enabled: w.enabled === true,
      ...(s(w.title, 300) ? { title: s(w.title, 300) } : {}),
      ...(s(w.body, LIMITS.help) ? { body: s(w.body, LIMITS.help) } : {}),
      ...(safeUrl(w.image) ? { image: safeUrl(w.image) } : {}),
      ...(s(w.buttonLabel, 60) ? { buttonLabel: s(w.buttonLabel, 60) } : {}),
    };
  }
  return def;
}

/** Things to fix before publishing: rules that point at later or missing questions, empty choices… */
export function definitionProblems(def: FormDefinition): string[] {
  const problems: string[] = [];
  const earlier = new Set<string>();
  const vars = new Set((def.variables ?? []).map((v) => v.id));
  const pageIds = def.pages.map((p) => p.id);
  const endingIds = new Set((def.endings ?? []).map((e) => e.id));
  const sourceOk = (src: string) => earlier.has(src) || vars.has(src) || src === "score" || src.startsWith("hca:") || src.startsWith("url:");
  for (const [pi, page] of def.pages.entries()) {
    for (const c of page.showIf?.conditions ?? []) if (!sourceOk(c.source)) problems.push(`Page ${pi + 1}'s rule points at a question that isn't before it`);
    for (const field of page.fields) {
      for (const c of field.showIf?.conditions ?? []) if (!sourceOk(c.source)) problems.push(`"${field.label}" has a rule pointing at a later or missing question`);
      if (hasOptions(field.type) && !field.options?.length) problems.push(`"${field.label}" needs at least one option`);
      if ((field.type === "ranking" || field.type === "matrix") && (field.options?.length ?? 0) < 1) problems.push(`"${field.label}" needs at least one row`);
      if ((field.type === "matrix" || field.type === "table") && (field.columns?.length ?? 0) < 1) problems.push(`"${field.label}" needs at least one column`);
      if ((field.type === "image_block" || field.type === "video" || field.type === "pdf") && !field.src) problems.push(`The ${FIELDS[field.type].label.toLowerCase()} on page ${pi + 1} has nothing to show yet`);
      if ((field.type === "submission_picker" || field.type === "record_picker") && !field.picker) problems.push(`"${field.label}" has nothing to pick from yet`);
      if (field.type === "payment") {
        if (!field.payment?.connectionId) problems.push(`"${field.label}" needs a Stripe account`);
        if (field.payment?.variable ? !vars.has(field.payment.variable) : !field.payment?.amount) problems.push(`"${field.label}" needs an amount`);
      }
      if (field.type === "schedule" && !Object.keys(field.schedule?.hours ?? {}).length) problems.push(`"${field.label}" has no open hours`);
      if (field.type === "social" && !field.platforms?.length) problems.push(`"${field.label}" doesn't ask for any links`);
      earlier.add(field.id);
    }
    for (const j of page.jumps ?? []) {
      for (const c of j.conditions) if (!sourceOk(c.source)) problems.push(`A jump on page ${pi + 1} reads a question that isn't on or before it`);
      if (j.to.startsWith("end:")) {
        if (!endingIds.has(j.to.slice(4))) problems.push(`A jump on page ${pi + 1} goes to an ending that doesn't exist`);
      } else if (j.to !== "submit" && pageIds.indexOf(j.to) <= pi) problems.push(`A jump on page ${pi + 1} goes backwards or to a missing page; jumps only go forward`);
    }
  }
  if (allFields(def).filter((f) => f.type === "payment").length > 1) problems.push("A form can take one payment. Add the prices up in a calculation instead");
  if (!allFields(def).some((f) => isInput(f.type))) problems.push("Add at least one question");
  return problems;
}

const CHANNEL_ID = /^[CG](?=[A-Z0-9]*[0-9])[A-Z0-9]{8,12}$/;
export const isChannelId = (v: string) => CHANNEL_ID.test(v.trim().toUpperCase());

/** Rebuilds settings from known keys. `passwordHash` is kept from `current`; the API sets it separately. */
export function sanitizeSettings(raw: unknown, current: FormSettings = DEFAULT_SETTINGS): FormSettings {
  const r = (raw ?? {}) as Partial<FormSettings>;
  const d = DEFAULT_SETTINGS;
  const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  const date = (v: unknown) => (typeof v === "string" && v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
  const list = (v: unknown, max: number, each: (x: string) => string | null) =>
    [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string").map(each).filter((x): x is string => !!x))].slice(0, max);
  const ec = (r.emailConfirmation ?? {}) as Partial<FormSettings["emailConfirmation"]>;
  const labels = (r.labels ?? {}) as Partial<FormSettings["labels"]>;
  const seo = (r.seo ?? {}) as Partial<FormSettings["seo"]>;
  const limit = n(r.responseLimit);
  return {
    access: pickOne(r.access, ACCESS_MODES) ?? d.access,
    verifiedOnly: bool(r.verifiedOnly, d.verifiedOnly),
    yswsOnly: bool(r.yswsOnly, d.yswsOnly),
    allowlist: list(r.allowlist, 2000, (x) => x.trim().toLowerCase().slice(0, 254) || null),
    passwordHash: current.passwordHash,
    oneResponse: bool(r.oneResponse, d.oneResponse),
    allowEdits: bool(r.allowEdits, d.allowEdits),
    allowWithdraw: bool(r.allowWithdraw, d.allowWithdraw),
    opensAt: date(r.opensAt),
    closesAt: date(r.closesAt),
    responseLimit: limit && limit > 0 ? Math.trunc(limit) : null,
    closedMessage: (s(r.closedMessage, 1000) ?? d.closedMessage).trim() || d.closedMessage,
    showProgress: bool(r.showProgress, d.showProgress),
    allowBack: bool(r.allowBack, d.allowBack),
    saveDrafts: bool(r.saveDrafts, d.saveDrafts),
    captcha: bool(r.captcha, d.captcha),
    reviewable: bool(r.reviewable, d.reviewable),
    allowSelfDecide: bool(r.allowSelfDecide, d.allowSelfDecide),
    blindReview: bool(r.blindReview, d.blindReview),
    scoring:
      r.scoring && typeof r.scoring === "object"
        ? Object.fromEntries(
            Object.entries(r.scoring as Record<string, { weight?: unknown; rubric?: unknown } | null>)
              .slice(0, 200)
              .flatMap(([id, v]) => {
                if (cleanId(id) !== id || !v || typeof v !== "object") return [];
                const rubric = s(v.rubric, LIMITS.help)?.trim();
                return [[id, { weight: v.weight === 2 || v.weight === 3 ? v.weight : (1 as const), ...(rubric ? { rubric } : {}) }]];
              }),
          )
        : null,
    notifyOnSubmit: bool(r.notifyOnSubmit, d.notifyOnSubmit),
    notifyOnDecision: bool(r.notifyOnDecision, d.notifyOnDecision),
    messages: Object.fromEntries(
      (["received", "accepted", "needs_info", "rejected"] as const).flatMap((k) => {
        const v = (r.messages as Record<string, unknown> | undefined)?.[k];
        return typeof v === "string" && v.trim() ? [[k, v.slice(0, 1500)]] : [];
      }),
    ),
    acceptSlackChannels: list(r.acceptSlackChannels, 10, (c) => (isChannelId(c) ? c.trim().toUpperCase() : null)),
    slackWebhookUrl: (() => {
      const u = s(r.slackWebhookUrl, 500)?.trim() ?? "";
      return /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/.test(u) ? u : "";
    })(),
    slackChannelId: (() => {
      const c = s(r.slackChannelId, 20)?.trim().toUpperCase() ?? "";
      return isChannelId(c) ? c : "";
    })(),
    notifyEmails: list(r.notifyEmails, 20, (x) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim()) ? x.trim().toLowerCase() : null)),
    emailConfirmation: {
      enabled: ec.enabled === true,
      ...(cleanId(ec.fieldId) ? { fieldId: cleanId(ec.fieldId)! } : {}),
      subject: (s(ec.subject, 200) ?? d.emailConfirmation.subject).trim() || d.emailConfirmation.subject,
      body: s(ec.body, 5000) ?? d.emailConfirmation.body,
      includeAnswers: ec.includeAnswers !== false,
    },
    webhooks: (Array.isArray(r.webhooks) ? r.webhooks : []).slice(0, 10).flatMap((w) => {
      const url = s(w?.url, 2000)?.trim();
      if (!url || !/^https?:\/\//.test(url)) return [];
      const events = list(w.events, WEBHOOK_EVENTS.length, (e) => ((WEBHOOK_EVENTS as readonly string[]).includes(e) ? e : null)) as FormSettings["webhooks"][number]["events"];
      return [
        {
          id: cleanId(w.id) ?? newId("w_"),
          url,
          ...(s(w.secret, 200) ? { secret: s(w.secret, 200) } : {}),
          events: events.length ? events : ["response.submitted"],
          enabled: w.enabled !== false,
        },
      ];
    }),
    labels: Object.fromEntries(
      (Object.keys(DEFAULT_LABELS) as (keyof typeof DEFAULT_LABELS)[]).map((k) => [k, s(labels[k], 60)?.trim() || DEFAULT_LABELS[k]]),
    ) as FormSettings["labels"],
    seo: {
      title: s(seo.title, 200) ?? "",
      description: s(seo.description, 500) ?? "",
      image: safeUrl(seo.image) ?? "",
      noindex: seo.noindex === true,
    },
    confirmation: (s(r.confirmation, 2000) ?? d.confirmation).trim() || d.confirmation,
  };
}

export function slugify(title: string) {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "form"
  );
}

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
export const RESERVED_SLUGS = new Set(["new", "edit", "admin", "api", "embed", "login", "logout", "dashboard", "settings"]);

/** Open right now, given status, the schedule and the response cap. */
export function windowState(status: string, settings: Pick<FormSettings, "opensAt" | "closesAt" | "responseLimit">, submitted = 0, now = Date.now()) {
  if (status === "archived") return "archived" as const;
  if (status !== "open") return status === "draft" ? ("draft" as const) : ("closed" as const);
  if (settings.opensAt && Date.parse(settings.opensAt) > now) return "upcoming" as const;
  if (settings.closesAt && Date.parse(settings.closesAt) <= now) return "closed" as const;
  if (settings.responseLimit && submitted >= settings.responseLimit) return "full" as const;
  return "open" as const;
}
