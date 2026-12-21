// The field registry: one entry per field type with its label, defaults and validator.
// Pure, so the browser and the server validate with exactly the same code.

import { describeAvailability, fmtOffset, isTimeZone, offsetMinutes, SLOTS } from "./time";
import { OTHER_PREFIX, type AddressValue, type AnswerValue, type FieldType, type FileRef, type FormField, type MatrixValue } from "./types";

export type FieldCtx = {
  /** Server only: the uploads this person may attach, by id. The browser skips the check. */
  files?: Map<string, FileRef>;
};

export type FieldGroup = "Text" | "Choice" | "Values" | "Rich" | "Layout";

type Spec = {
  label: string;
  hint: string;
  group: FieldGroup;
  /** Short icon text for the add menu. */
  icon: string;
  defaults: () => Partial<FormField>;
  /** Normalized value, or an error message. A `null` value means "no answer". */
  validate: (raw: unknown, field: FormField, ctx: FieldCtx) => { value: AnswerValue } | { error: string };
};

const ok = (value: AnswerValue) => ({ value });
const err = (error: string) => ({ error });
const blank = (raw: unknown) => raw === null || raw === undefined || raw === "";

export const TEXT_LIMIT = { short_text: 300, long_text: 5000 } as const;
const HARD_LIMIT = { short_text: 1000, long_text: 50000 } as const;

function text(kind: "short_text" | "long_text") {
  return (raw: unknown, f: FormField) => {
    if (blank(raw)) return ok(null);
    if (typeof raw !== "string") return err("Expected text");
    const value = kind === "short_text" ? raw.replace(/\s+/g, " ").trim() : raw.replace(/\r\n/g, "\n").trim();
    if (!value) return ok(null);
    const max = Math.min(f.max ?? TEXT_LIMIT[kind], HARD_LIMIT[kind]);
    if (value.length > max) return err(`Keep it under ${max} characters (${value.length} now)`);
    if (f.min && value.length < f.min) return err(`At least ${f.min} characters (${value.length} so far)`);
    if (kind === "short_text" && f.pattern) {
      const re = safeRegex(f.pattern);
      if (re && !re.test(value)) return err(f.patternMessage || "That doesn't look right");
    }
    return ok(value);
  };
}

export function safeRegex(pattern: string) {
  try {
    return new RegExp(`^(?:${pattern})$`, "u");
  } catch {
    return null;
  }
}

function choiceValue(raw: unknown, f: FormField) {
  if (typeof raw !== "string") return err("Pick one");
  if (!raw) return ok(null);
  if ((f.options ?? []).some((o) => o.id === raw)) return ok(raw);
  if (f.allowOther && raw.startsWith(OTHER_PREFIX)) {
    const other = raw.slice(OTHER_PREFIX.length).replace(/\s+/g, " ").trim();
    if (!other) return err("Fill in the other option");
    if (other.length > 200) return err("Keep it under 200 characters");
    return ok(OTHER_PREFIX + other);
  }
  return err("Pick one of the options");
}

export const isHttpUrl = (s: string) => {
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

export const GITHUB_REPO = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/?$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX = /^#[0-9a-f]{6}$/i;

const toNumber = (raw: unknown) => (typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : NaN);

function range(f: FormField, value: number, what = "") {
  if (f.min !== undefined && value < f.min) return `At least ${f.min}${what}`;
  if (f.max !== undefined && value > f.max) return `At most ${f.max}${what}`;
  return null;
}

export function scaleRange(f: FormField): [number, number] {
  const lo = Math.max(0, Math.min(1, Math.trunc(f.min ?? 1)));
  const hi = Math.max(lo + 1, Math.min(10, Math.trunc(f.max ?? 5)));
  return [lo, hi];
}

export function ratingMax(f: FormField) {
  return Math.max(3, Math.min(10, Math.trunc(f.max ?? 5)));
}

export function sliderRange(f: FormField): { min: number; max: number; step: number } {
  const min = Number.isFinite(f.min) ? f.min! : 0;
  const max = Number.isFinite(f.max) && f.max! > min ? f.max! : min + 100;
  const step = Number.isFinite(f.step) && f.step! > 0 ? f.step! : 1;
  return { min, max, step };
}

const opts = (...labels: string[]) => labels.map(opt);

export const FIELDS: Record<FieldType, Spec> = {
  short_text: {
    label: "Short answer",
    hint: "One line",
    group: "Text",
    icon: "Aa",
    defaults: () => ({ label: "Untitled question" }),
    validate: text("short_text"),
  },
  long_text: {
    label: "Paragraph",
    hint: "Longer, multi-line",
    group: "Text",
    icon: "¶",
    defaults: () => ({ label: "Untitled question" }),
    validate: text("long_text"),
  },
  email: {
    label: "Email",
    hint: "Checked format",
    group: "Text",
    icon: "@",
    defaults: () => ({ label: "Email", placeholder: "you@example.com" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Expected an email");
      const v = raw.trim().toLowerCase();
      if (!v) return ok(null);
      return v.length <= 254 && EMAIL.test(v) ? ok(v) : err("Enter an email like you@example.com");
    },
  },
  phone: {
    label: "Phone",
    hint: "With country code",
    group: "Text",
    icon: "☏",
    defaults: () => ({ label: "Phone number", placeholder: "+1 555 123 4567" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Enter a phone number");
      const v = raw.trim();
      const digits = v.replace(/\D/g, "");
      if (!/^\+?[\d\s().-]{4,30}$/.test(v) || digits.length < 5 || digits.length > 16) return err("Enter a phone number, like +1 555 123 4567");
      return ok(v.replace(/\s+/g, " "));
    },
  },
  url: {
    label: "Link",
    hint: "Any web address",
    group: "Text",
    icon: "🔗",
    defaults: () => ({ label: "Link", placeholder: "https://" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Enter a link");
      let v = raw.trim();
      if (!v) return ok(null);
      if (!/^[a-z]+:\/\//i.test(v) && /^[\w-]+(\.[\w-]+)+/.test(v)) v = `https://${v}`;
      if (v.length > 2000 || !isHttpUrl(v)) return err("Enter a full link starting with https://");
      return ok(v);
    },
  },
  number: {
    label: "Number",
    hint: "Optional range, units",
    group: "Values",
    icon: "#",
    defaults: () => ({ label: "Untitled question" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const n = toNumber(raw);
      if (!Number.isFinite(n)) return err("Enter a number");
      const r = range(f, n);
      if (r) return err(r);
      if (f.step && f.step > 0 && f.step % 1 === 0 && !Number.isInteger(n)) return err("Enter a whole number");
      return ok(n);
    },
  },
  single_choice: {
    label: "Multiple choice",
    hint: "Pick one",
    group: "Choice",
    icon: "◉",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2") }),
    validate: (raw, f) => (blank(raw) ? ok(null) : choiceValue(raw, f)),
  },
  multi_choice: {
    label: "Checkboxes",
    hint: "Pick any",
    group: "Choice",
    icon: "☑",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2") }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (!Array.isArray(raw)) return err("Pick from the list");
      const picks: string[] = [];
      for (const item of raw) {
        const r = choiceValue(item, f);
        if ("error" in r) return r;
        if (typeof r.value === "string" && !picks.includes(r.value)) picks.push(r.value);
      }
      if (!picks.length) return ok(null);
      if (f.min && picks.length < f.min) return err(`Pick at least ${f.min}`);
      if (f.max && picks.length > f.max) return err(`Pick at most ${f.max}`);
      return ok(picks);
    },
  },
  dropdown: {
    label: "Dropdown",
    hint: "Pick one, long lists",
    group: "Choice",
    icon: "▾",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2", "Option 3") }),
    validate: (raw, f) => (blank(raw) ? ok(null) : choiceValue(raw, f)),
  },
  yes_no: {
    label: "Yes / No",
    hint: "Two buttons",
    group: "Choice",
    icon: "⇄",
    defaults: () => ({ label: "Untitled question" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (raw === true || raw === "yes") return ok("yes");
      if (raw === false || raw === "no") return ok("no");
      return err("Pick yes or no");
    },
  },
  ranking: {
    label: "Ranking",
    hint: "Drag into order",
    group: "Choice",
    icon: "≡",
    defaults: () => ({ label: "Put these in order", options: opts("First thing", "Second thing", "Third thing") }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (!Array.isArray(raw)) return err("Put the options in order");
      const ids = (f.options ?? []).map((o) => o.id);
      const order = raw.filter((x): x is string => typeof x === "string" && ids.includes(x));
      if (new Set(order).size !== ids.length || order.length !== ids.length) return err("Rank every option");
      return ok(order);
    },
  },
  matrix: {
    label: "Matrix",
    hint: "Rows × columns grid",
    group: "Choice",
    icon: "⊞",
    defaults: () => ({ label: "Rate each of these", options: opts("Row 1", "Row 2"), columns: opts("Bad", "Okay", "Good") }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "object" || Array.isArray(raw)) return err("Pick an answer in each row");
      const cols = new Set((f.columns ?? []).map((c) => c.id));
      const out: MatrixValue = {};
      for (const row of f.options ?? []) {
        const v = (raw as Record<string, unknown>)[row.id];
        if (f.multiPerRow) {
          const picks = Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && cols.has(x)))] : [];
          if (picks.length) out[row.id] = picks;
        } else if (typeof v === "string" && cols.has(v)) out[row.id] = v;
      }
      const answered = Object.keys(out).length;
      if (!answered) return ok(null);
      if (f.required && answered < (f.options ?? []).length) return err("Answer every row");
      return ok(out);
    },
  },
  consent: {
    label: "Agreement",
    hint: "Boxes to tick",
    group: "Choice",
    icon: "✓",
    defaults: () => ({ label: "Agreements", options: opts("I confirm everything above is true"), required: true }),
    // With options: one checkbox per statement, stored as the ticked ids; required means all of them.
    // Without: a single checkbox labelled by the question itself, stored as true.
    validate: (raw, f) => {
      if (f.options?.length) {
        const ids = new Set(f.options.map((o) => o.id));
        const picks = Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === "string" && ids.has(x)))] : [];
        if (!picks.length) return ok(null);
        if (f.required && picks.length < ids.size) return err(ids.size === 2 ? "Tick both to continue" : "Tick all of these to continue");
        return ok(picks);
      }
      return ok(raw === true || raw === "true" ? true : null);
    },
  },
  scale: {
    label: "Opinion scale",
    hint: "1 to 5, 0 to 10 (NPS)…",
    group: "Values",
    icon: "⋯",
    defaults: () => ({ label: "Untitled question", min: 1, max: 5, minLabel: "Not at all", maxLabel: "Very" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const n = toNumber(raw);
      const [lo, hi] = scaleRange(f);
      if (!Number.isInteger(n) || n < lo || n > hi) return err(`Pick ${lo} to ${hi}`);
      return ok(n);
    },
  },
  rating: {
    label: "Rating",
    hint: "Stars, hearts…",
    group: "Values",
    icon: "★",
    defaults: () => ({ label: "How would you rate it?", max: 5, icon: "star" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const n = toNumber(raw);
      const hi = ratingMax(f);
      if (!Number.isInteger(n) || n < 1 || n > hi) return err(`Pick 1 to ${hi}`);
      return ok(n);
    },
  },
  slider: {
    label: "Slider",
    hint: "Drag to a value",
    group: "Values",
    icon: "⊸",
    defaults: () => ({ label: "Untitled question", min: 0, max: 100, step: 1 }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const n = toNumber(raw);
      const r = sliderRange(f);
      if (!Number.isFinite(n) || n < r.min || n > r.max) return err(`Pick ${r.min} to ${r.max}`);
      return ok(n);
    },
  },
  date: {
    label: "Date",
    hint: "Calendar date",
    group: "Values",
    icon: "📅",
    defaults: () => ({ label: "Date" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Pick a date");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) return err("Pick a valid date");
      if (f.minDate && raw < f.minDate) return err(`Pick ${f.minDate} or later`);
      if (f.maxDate && raw > f.maxDate) return err(`Pick ${f.maxDate} or earlier`);
      return ok(raw);
    },
  },
  time: {
    label: "Time",
    hint: "Hours and minutes",
    group: "Values",
    icon: "⏱",
    defaults: () => ({ label: "Time" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return err("Pick a valid time");
      return ok(raw);
    },
  },
  color: {
    label: "Color",
    hint: "Color picker",
    group: "Values",
    icon: "🎨",
    defaults: () => ({ label: "Pick a color" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string" || !HEX.test(raw.trim())) return err("Pick a color");
      return ok(raw.trim().toLowerCase());
    },
  },
  file: {
    label: "File upload",
    hint: "Images, PDFs, anything",
    group: "Rich",
    icon: "⇪",
    defaults: () => ({ label: "Upload a file", max: 1, maxSizeMb: 10, accept: "" }),
    validate: (raw, f, ctx) => {
      if (blank(raw)) return ok(null);
      if (!Array.isArray(raw)) return err("Upload the file again");
      const refs: string[] = [];
      for (const item of raw) {
        const id = typeof item === "string" ? item : typeof item === "object" && item && "id" in item ? String((item as { id: unknown }).id) : "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return err("Upload the file again");
        if (ctx.files && !ctx.files.has(id)) return err("Upload the file again");
        if (!refs.includes(id)) refs.push(id);
      }
      if (!refs.length) return ok(null);
      const max = Math.max(1, f.max ?? 1);
      if (refs.length > max) return err(max === 1 ? "Upload one file" : `Upload at most ${max} files`);
      if (f.min && refs.length < f.min) return err(`Upload at least ${f.min} files`);
      return ok(refs);
    },
  },
  signature: {
    label: "Signature",
    hint: "Draw to sign",
    group: "Rich",
    icon: "✍",
    defaults: () => ({ label: "Sign here" }),
    validate: (raw, _f, ctx) => {
      if (blank(raw)) return ok(null);
      // Stored as an upload (a PNG of the drawing), like a file field with one file.
      const id = Array.isArray(raw) ? raw[0] : raw;
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return err("Sign again");
      if (ctx.files && !ctx.files.has(id)) return err("Sign again");
      return ok([id]);
    },
  },
  address: {
    label: "Address",
    hint: "Street, city, country",
    group: "Rich",
    icon: "⌂",
    defaults: () => ({ label: "Address", addressParts: { line2: true, state: true, postal: true, country: true } }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "object" || Array.isArray(raw)) return err("Fill in the address");
      const r = raw as Record<string, unknown>;
      const parts = f.addressParts ?? {};
      const pick = (k: keyof AddressValue) => (typeof r[k] === "string" ? (r[k] as string).replace(/\s+/g, " ").trim().slice(0, 200) : "");
      const out: AddressValue = { line1: pick("line1"), city: pick("city") };
      if (parts.line2) out.line2 = pick("line2");
      if (parts.state) out.state = pick("state");
      if (parts.postal) out.postal = pick("postal");
      if (parts.country) out.country = pick("country");
      const filled = Object.values(out).some(Boolean);
      if (!filled) return ok(null);
      const missing: string[] = [];
      if (!out.line1) missing.push("street");
      if (!out.city) missing.push("city");
      if (parts.postal && !out.postal) missing.push("postal code");
      if (parts.country && !out.country) missing.push("country");
      if (missing.length) return err(`Fill in the ${missing.join(", ")}`);
      for (const k of Object.keys(out) as (keyof AddressValue)[]) if (!out[k]) delete out[k];
      return ok(out as Record<string, unknown>);
    },
  },
  github: {
    label: "GitHub repo",
    hint: "github.com/owner/repo",
    group: "Rich",
    icon: "⌥",
    defaults: () => ({ label: "GitHub repository", placeholder: "https://github.com/you/project" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Enter a repo link");
      let v = raw.trim().replace(/\.git$/, "");
      if (!v) return ok(null);
      if (/^github\.com\//i.test(v)) v = `https://${v}`;
      if (/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(v)) v = `https://github.com/${v}`;
      return GITHUB_REPO.test(v) ? ok(v.replace(/\/$/, "")) : err("Use a link like https://github.com/you/project");
    },
  },
  timezone: {
    label: "Time zone",
    hint: "Filled in from their device",
    group: "Rich",
    icon: "🌐",
    defaults: () => ({ label: "What time zone are you in?", help: "We filled this in from your device. Change it if it's wrong." }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Pick a time zone");
      const v = raw.trim();
      return v.length <= 64 && isTimeZone(v) ? ok(v) : err("Pick a time zone from the list");
    },
  },
  availability: {
    label: "Weekly availability",
    hint: "Days × time of day",
    group: "Rich",
    icon: "▦",
    defaults: () => ({ label: "When are you usually free?", help: "In your own time zone." }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (!Array.isArray(raw)) return err("Pick the times you're free");
      const picks = [...new Set(raw.filter((s): s is string => typeof s === "string" && SLOTS.has(s)))];
      if (!picks.length) return ok(null);
      if (f.min && picks.length < f.min) return err(`Pick at least ${f.min} slots`);
      return ok(picks);
    },
  },
  hidden: {
    label: "Hidden field",
    hint: "From the link or Hack Club",
    group: "Rich",
    icon: "◌",
    defaults: () => ({ label: "Hidden value", prefill: { source: "url", value: "ref" } }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw === "number" && Number.isFinite(raw)) return ok(String(raw));
      if (typeof raw !== "string") return ok(null);
      return ok(raw.slice(0, 2000));
    },
  },
  statement: {
    label: "Text block",
    hint: "Heading or info",
    group: "Layout",
    icon: "T",
    defaults: () => ({ label: "A note for the person filling this in", size: "md" }),
    validate: () => ok(null),
  },
  image_block: {
    label: "Image",
    hint: "A picture, no answer",
    group: "Layout",
    icon: "🖼",
    defaults: () => ({ label: "Image", hideLabel: true, src: "" }),
    validate: () => ok(null),
  },
  video: {
    label: "Video",
    hint: "YouTube, Vimeo, file",
    group: "Layout",
    icon: "▶",
    defaults: () => ({ label: "Video", hideLabel: true, src: "" }),
    validate: () => ok(null),
  },
  divider: {
    label: "Divider",
    hint: "A line",
    group: "Layout",
    icon: "—",
    defaults: () => ({ label: "Divider", hideLabel: true }),
    validate: () => ok(null),
  },
};

export const FIELD_GROUPS: FieldGroup[] = ["Text", "Choice", "Values", "Rich", "Layout"];

const LAYOUT_TYPES = new Set<FieldType>(["statement", "image_block", "video", "divider"]);
/** Takes an answer. */
export const isInput = (t: FieldType) => !LAYOUT_TYPES.has(t);
/** Has a visible input the person interacts with (hidden fields don't). */
export const isVisibleInput = (t: FieldType) => isInput(t) && t !== "hidden";
export const hasOptions = (t: FieldType) => t === "single_choice" || t === "multi_choice" || t === "dropdown";
/** Types that carry an options list. */
export const takesOptions = (t: FieldType) => hasOptions(t) || t === "consent" || t === "ranking" || t === "matrix";
/** Answers are uploads. */
export const isUpload = (t: FieldType) => t === "file" || t === "signature";
/** Types whose answers can be checked against a quiz key. */
export const isQuizzable = (t: FieldType) => t === "single_choice" || t === "multi_choice" || t === "dropdown" || t === "short_text" || t === "number" || t === "yes_no";

/** Short random id; ids only need to be unique within a form. */
export function newId(prefix: string) {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

export function opt(label: string) {
  return { id: newId("o_"), label };
}

export function newField(type: FieldType): FormField {
  return { id: newId("f_"), type, ...FIELDS[type].defaults() } as FormField;
}

/** "What's your name?" -> "whats_your_name". */
export function refFromLabel(label: string) {
  return (
    label
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32) || "field"
  );
}

export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

const optLabel = (field: FormField, v: string) =>
  v.startsWith(OTHER_PREFIX) ? `Other: ${v.slice(OTHER_PREFIX.length)}` : (field.options?.find((o) => o.id === v)?.label ?? v);

/** Human-readable answer, for the inbox, the table, CSV, emails and Slack. */
export function displayAnswer(field: FormField, value: AnswerValue | undefined, files?: Map<string, FileRef>): string {
  if (value === null || value === undefined || value === "") return "";
  switch (field.type) {
    case "single_choice":
    case "dropdown":
      return optLabel(field, String(value));
    case "multi_choice":
    case "ranking":
      return Array.isArray(value) ? value.map((v, i) => (field.type === "ranking" ? `${i + 1}. ` : "") + optLabel(field, v)).join(", ") : optLabel(field, String(value));
    case "consent":
      if (Array.isArray(value)) return value.map((v) => optLabel(field, v)).join("; ");
      return value === true ? "Yes" : "";
    case "yes_no":
      return value === "yes" ? "Yes" : value === "no" ? "No" : String(value);
    case "matrix": {
      if (typeof value !== "object" || Array.isArray(value)) return "";
      const col = (id: string) => field.columns?.find((c) => c.id === id)?.label ?? id;
      return (field.options ?? [])
        .flatMap((row) => {
          const v = (value as MatrixValue)[row.id];
          if (v === undefined) return [];
          return [`${row.label}: ${Array.isArray(v) ? v.map(col).join(", ") : col(v)}`];
        })
        .join("; ");
    }
    case "address": {
      if (typeof value !== "object" || Array.isArray(value)) return String(value);
      const a = value as AddressValue;
      return [a.line1, a.line2, a.city, [a.state, a.postal].filter(Boolean).join(" "), a.country].filter(Boolean).join(", ");
    }
    case "file":
    case "signature":
      return Array.isArray(value) ? value.map((id) => files?.get(id)?.name ?? `file ${id.slice(0, 8)}`).join(", ") : "";
    case "timezone":
      return `${value} (${fmtOffset(offsetMinutes(String(value)))})`;
    case "availability":
      return Array.isArray(value) ? describeAvailability(value) : String(value);
    case "number": {
      return `${field.prefix ?? ""}${value}${field.suffix ? ` ${field.suffix}` : ""}`;
    }
    case "rating":
      return `${value}/${ratingMax(field)}`;
    default:
      if (Array.isArray(value)) return value.join(", ");
      if (typeof value === "object") return JSON.stringify(value);
      return String(value);
  }
}

/** Plain value for webhooks and the API: option labels instead of ids, files as ids. */
export function exportValue(field: FormField, value: AnswerValue | undefined): unknown {
  if (value === null || value === undefined) return null;
  switch (field.type) {
    case "single_choice":
    case "dropdown":
      return optLabel(field, String(value));
    case "multi_choice":
    case "ranking":
    case "consent":
      return Array.isArray(value) ? value.map((v) => optLabel(field, v)) : value;
    case "matrix": {
      if (typeof value !== "object" || Array.isArray(value)) return null;
      const col = (id: string) => field.columns?.find((c) => c.id === id)?.label ?? id;
      return Object.fromEntries(
        (field.options ?? []).flatMap((row) => {
          const v = (value as MatrixValue)[row.id];
          return v === undefined ? [] : [[row.label, Array.isArray(v) ? v.map(col) : col(v)]];
        }),
      );
    }
    default:
      return value;
  }
}
