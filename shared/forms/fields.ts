// The field registry: one entry per field type with its label, defaults and validator.
// Pure, so the browser and the server validate with exactly the same code.

import { fmtMoney } from "./money";
import { stripMarkdown } from "./markdown";
import { defaultSchedule, fmtSlot } from "./schedule";
import { SOCIALS, socialLink } from "./social";
import { describeAvailability, fmtOffset, isTimeZone, offsetMinutes, SLOTS } from "./time";
import {
  OTHER_PREFIX,
  type AddressValue,
  type AnswerValue,
  type DateRangeValue,
  type FieldType,
  type FileRef,
  type FormField,
  type LocationValue,
  type MatrixValue,
  type PaymentValue,
  type PickValue,
  type ScheduleValue,
  type TableValue,
} from "./types";

export type FieldCtx = {
  /** Server only: the uploads this person may attach, by id. The browser skips the check. */
  files?: Map<string, FileRef>;
  /** Previews can't take payments. */
  skipPayments?: boolean;
};

type Spec = {
  label: string;
  /** Lucide icon name. */
  icon: string;
  defaults: () => Partial<FormField>;
  /** Normalized value, or an error message. A `null` value means "no answer". */
  validate: (raw: unknown, field: FormField, ctx: FieldCtx) => { value: AnswerValue } | { error: string };
};

const ok = (value: AnswerValue) => ({ value });
const err = (error: string) => ({ error });
const blank = (raw: unknown) => raw === null || raw === undefined || raw === "";

export const TEXT_LIMIT = { short_text: 300, long_text: 5000, rich_text: 10000 } as const;
const HARD_LIMIT = { short_text: 1000, long_text: 50000, rich_text: 50000 } as const;

function text(kind: keyof typeof TEXT_LIMIT) {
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

/** Links typed or pasted together, apart by spaces, new lines or commas. */
export const splitLinks = (raw: string) => raw.split(/\s+|,(?=\s|https?:|$)/i).filter(Boolean);
const fullLink = (v: string) => (!/^[a-z]+:\/\//i.test(v) && /^[\w-]+(\.[\w-]+)+/.test(v) ? `https://${v}` : v);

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

function multiChoiceValue(raw: unknown, f: FormField) {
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
}

function pickValue(raw: unknown, f: FormField) {
  if (blank(raw)) return ok(null);
  const items = (raw as Partial<PickValue>)?.items;
  if (!Array.isArray(items)) return err("Pick from the list");
  const picks = items.flatMap((i) => (typeof i?.id === "string" && /^[\w-]{1,64}$/.test(i.id) ? [{ id: i.id, label: String(i.label ?? "").slice(0, 300) }] : []));
  if (!picks.length) return ok(null);
  if (picks.length > (f.max ?? 1)) return err(`Pick at most ${f.max ?? 1}`);
  return ok({ items: picks });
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

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

function dayOutOfRange(day: string, f: FormField) {
  if (f.minDate && day < f.minDate) return `Pick ${f.minDate} or later`;
  if (f.maxDate && day > f.maxDate) return `Pick ${f.maxDate} or earlier`;
  return null;
}

/** Drawings and recordings: exactly one upload, stored like a file field with one file. */
function singleUpload(message: string) {
  return (raw: unknown, _f: FormField, ctx: FieldCtx) => {
    if (blank(raw)) return ok(null);
    const id = Array.isArray(raw) ? raw[0] : raw;
    if (id === undefined) return ok(null);
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return err(message);
    if (ctx.files && !ctx.files.has(id)) return err(message);
    return ok([id]);
  };
}

export const TABLE_ROWS_MAX = 50;

const opts = (...labels: string[]) => labels.map(opt);

export const FIELDS: Record<FieldType, Spec> = {
  short_text: {
    label: "Short answer",
    icon: "i-lucide-minus",
    defaults: () => ({ label: "Untitled question" }),
    validate: text("short_text"),
  },
  long_text: {
    label: "Long answer",
    icon: "i-lucide-text",
    defaults: () => ({ label: "Untitled question" }),
    validate: text("long_text"),
  },
  rich_text: {
    label: "Rich text",
    icon: "i-lucide-letter-text",
    defaults: () => ({ label: "Untitled question" }),
    validate: text("rich_text"),
  },
  // The server swaps a password for `true` before saving, so `true` means "entered earlier".
  password: {
    label: "Password",
    icon: "i-lucide-key-round",
    defaults: () => ({ label: "Password" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (raw === true) return ok(true);
      if (typeof raw !== "string" || raw.length > 200) return err("Keep it under 200 characters");
      return ok(raw);
    },
  },
  email: {
    label: "Email",
    icon: "i-lucide-mail",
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
    icon: "i-lucide-phone",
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
    label: "URL",
    icon: "i-lucide-link",
    defaults: () => ({ label: "Link", placeholder: "https://" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Enter a link");
      const links = splitLinks(raw);
      if (!links.length) return ok(null);
      if (!f.multiple && links.length > 1 && links.every((l) => isHttpUrl(fullLink(l)))) return err("This takes one link, so pick your best one");
      if (links.length > 20) return err("Keep it to 20 links");
      const full = (f.multiple ? links : [raw.trim()]).map(fullLink);
      const wrong = full.find((l) => l.length > 2000 || !isHttpUrl(l));
      if (wrong) return err(f.multiple && full.length > 1 ? `"${wrong.slice(0, 60)}" isn't a link` : "Enter a full link starting with https://");
      return ok([...new Set(full)].join("\n"));
    },
  },
  number: {
    label: "Number",
    icon: "i-lucide-hash",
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
    icon: "i-lucide-circle-dot",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2") }),
    validate: (raw, f) => (blank(raw) ? ok(null) : choiceValue(raw, f)),
  },
  multi_choice: {
    label: "Checkboxes",
    icon: "i-lucide-square-check",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2") }),
    validate: multiChoiceValue,
  },
  dropdown: {
    label: "Dropdown",
    icon: "i-lucide-square-chevron-down",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2", "Option 3") }),
    validate: (raw, f) => (blank(raw) ? ok(null) : choiceValue(raw, f)),
  },
  multi_select: {
    label: "Multiselect",
    icon: "i-lucide-tags",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2", "Option 3") }),
    validate: multiChoiceValue,
  },
  yes_no: {
    label: "Yes / no",
    icon: "i-lucide-toggle-left",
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
    icon: "i-lucide-list-ordered",
    defaults: () => ({ label: "Untitled question", options: opts("Option 1", "Option 2", "Option 3") }),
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
    label: "Choice matrix",
    icon: "i-lucide-grid-3x3",
    defaults: () => ({ label: "Untitled question", options: opts("Row 1", "Row 2", "Row 3"), columns: opts("Column 1", "Column 2", "Column 3") }),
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
    label: "Checkbox",
    icon: "i-lucide-check-check",
    defaults: () => ({ label: "I agree" }),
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
    icon: "i-lucide-gauge",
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
    label: "Star rating",
    icon: "i-lucide-star",
    defaults: () => ({ label: "Untitled question", max: 5, icon: "star" }),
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
    icon: "i-lucide-sliders-horizontal",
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
    label: "Date picker",
    icon: "i-lucide-calendar",
    defaults: () => ({ label: "Date" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (!isDay(raw)) return err("Pick a valid date");
      const out = dayOutOfRange(raw, f);
      return out ? err(out) : ok(raw);
    },
  },
  time: {
    label: "Time",
    icon: "i-lucide-clock",
    defaults: () => ({ label: "Time" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return err("Pick a valid time");
      return ok(raw);
    },
  },
  datetime: {
    label: "Date and time",
    icon: "i-lucide-calendar-clock",
    defaults: () => ({ label: "Date and time" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(raw) || !isDay(raw.slice(0, 10))) return err("Pick a date and a time");
      const out = dayOutOfRange(raw.slice(0, 10), f);
      return out ? err(out) : ok(raw);
    },
  },
  date_range: {
    label: "Date range",
    icon: "i-lucide-calendar-days",
    defaults: () => ({ label: "Date range" }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const { start = "", end = "" } = (typeof raw === "object" ? raw : {}) as Partial<DateRangeValue>;
      if (!start && !end) return ok(null);
      if (!isDay(start) || !isDay(end)) return err("Pick a start and an end date");
      if (end < start) return err("The end date is before the start date");
      const out = dayOutOfRange(start, f) ?? dayOutOfRange(end, f);
      return out ? err(out) : ok({ start, end });
    },
  },
  color: {
    label: "Color picker",
    icon: "i-lucide-palette",
    defaults: () => ({ label: "Color" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string" || !HEX.test(raw.trim())) return err("Pick a color");
      return ok(raw.trim().toLowerCase());
    },
  },
  file: {
    label: "File uploader",
    icon: "i-lucide-upload",
    defaults: () => ({ label: "File upload", max: 1, maxSizeMb: 10, accept: "" }),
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
    icon: "i-lucide-signature",
    defaults: () => ({ label: "Signature" }),
    validate: singleUpload("Sign again"),
  },
  audio: {
    label: "Voice recording",
    icon: "i-lucide-mic",
    defaults: () => ({ label: "Voice recording" }),
    validate: singleUpload("Record it again"),
  },
  address: {
    label: "Address",
    icon: "i-lucide-map-pin-house",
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
  location: {
    label: "Location coordinates",
    icon: "i-lucide-map-pin",
    defaults: () => ({ label: "Location" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      const { lat, lng } = (typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      if (blank(lat) && blank(lng)) return ok(null);
      const [a, b] = [toNumber(lat), toNumber(lng)];
      if (!Number.isFinite(a) || Math.abs(a) > 90) return err("Latitude is a number from -90 to 90");
      if (!Number.isFinite(b) || Math.abs(b) > 180) return err("Longitude is a number from -180 to 180");
      return ok({ lat: a, lng: b });
    },
  },
  table: {
    label: "Table",
    icon: "i-lucide-table",
    defaults: () => ({
      label: "Untitled question",
      columns: [
        { ...opt("Column 1"), kind: "text" as const },
        { ...opt("Column 2"), kind: "text" as const },
      ],
    }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      const input = (raw as Partial<TableValue>)?.rows;
      if (!Array.isArray(input)) return err("Fill in the table");
      const rows: Record<string, string>[] = [];
      for (const r of input.slice(0, TABLE_ROWS_MAX)) {
        const row: Record<string, string> = {};
        for (const c of f.columns ?? []) {
          const cell = String((r as Record<string, unknown> | null)?.[c.id] ?? "").trim().slice(0, 1000);
          if (!cell) continue;
          if (c.kind === "number" && !Number.isFinite(Number(cell))) return err(`${c.label} needs a number`);
          if (c.kind === "date" && !isDay(cell)) return err(`${c.label} needs a date`);
          if (c.kind === "select" && !c.choices?.includes(cell)) return err(`Pick one of the choices for ${c.label}`);
          row[c.id] = cell;
        }
        if (Object.keys(row).length) rows.push(row);
      }
      if (!rows.length) return ok(null);
      if (f.min && rows.length < f.min) return err(`Add at least ${f.min} rows`);
      if (f.max && rows.length > f.max) return err(`Add at most ${f.max} rows`);
      return ok({ rows });
    },
  },
  github: {
    label: "GitHub repo",
    icon: "i-lucide-git-branch",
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
  social: {
    label: "Social links",
    icon: "i-lucide-at-sign",
    defaults: () => ({ label: "Social links", platforms: ["github", "instagram", "website"] }),
    validate: (raw, f) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "object" || Array.isArray(raw)) return err("Add a link");
      const out: Record<string, string> = {};
      for (const key of f.platforms ?? []) {
        const text = String((raw as Record<string, unknown>)[key] ?? "").trim();
        if (!text) continue;
        const link = socialLink(key, text);
        if (!link) return err(`Check the ${SOCIALS.find((s) => s.key === key)?.label ?? key} link`);
        out[key] = link;
      }
      return ok(Object.keys(out).length ? out : null);
    },
  },
  submission_picker: {
    label: "Submission picker",
    icon: "i-lucide-files",
    defaults: () => ({ label: "Untitled question" }),
    validate: pickValue,
  },
  record_picker: {
    label: "Record picker",
    icon: "i-lucide-database",
    defaults: () => ({ label: "Untitled question" }),
    validate: pickValue,
  },
  schedule: {
    label: "Scheduling",
    icon: "i-lucide-calendar-check",
    defaults: () => ({ label: "Pick a time", schedule: defaultSchedule() }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      const v = raw as Partial<ScheduleValue>;
      if (typeof v !== "object" || !v.start) return ok(null);
      const [a, b] = [Date.parse(String(v.start)), Date.parse(String(v.end))];
      if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return err("Pick a time");
      return ok({ start: new Date(a).toISOString(), end: new Date(b).toISOString(), timezone: isTimeZone(String(v.timezone)) ? String(v.timezone) : "UTC" });
    },
  },
  payment: {
    label: "Payment",
    icon: "i-lucide-credit-card",
    defaults: () => ({ label: "Payment", required: true, payment: { currency: "usd", amount: 10 } }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      const v = raw as Partial<PaymentValue>;
      if (typeof v !== "object" || !v.id) return ok(null);
      if (!/^pi_\w{6,100}$/.test(String(v.id)) || !Number.isInteger(v.amount) || !/^[a-z]{3}$/.test(String(v.currency))) return err("Pay again");
      return ok({ id: v.id, amount: v.amount!, currency: v.currency! });
    },
  },
  timezone: {
    label: "Time zone",
    icon: "i-lucide-globe",
    defaults: () => ({ label: "Time zone" }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw !== "string") return err("Pick a time zone");
      const v = raw.trim();
      return v.length <= 64 && isTimeZone(v) ? ok(v) : err("Pick a time zone from the list");
    },
  },
  availability: {
    label: "Weekly availability",
    icon: "i-lucide-calendar-range",
    defaults: () => ({ label: "Weekly availability" }),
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
    icon: "i-lucide-eye-off",
    defaults: () => ({ label: "Hidden value", prefill: { source: "url", value: "ref" } }),
    validate: (raw) => {
      if (blank(raw)) return ok(null);
      if (typeof raw === "number" && Number.isFinite(raw)) return ok(String(raw));
      if (typeof raw !== "string") return ok(null);
      return ok(raw.slice(0, 2000));
    },
  },
  heading: {
    label: "Heading",
    icon: "i-lucide-heading",
    defaults: () => ({ label: "Heading", size: "lg" }),
    validate: () => ok(null),
  },
  statement: {
    label: "Paragraph",
    icon: "i-lucide-pilcrow",
    defaults: () => ({ label: "Paragraph text", size: "md" }),
    validate: () => ok(null),
  },
  banner: {
    label: "Banner",
    icon: "i-lucide-info",
    defaults: () => ({ label: "Something people should know", tone: "info" }),
    validate: () => ok(null),
  },
  image_block: {
    label: "Image",
    icon: "i-lucide-image",
    defaults: () => ({ label: "Image", hideLabel: true, src: "" }),
    validate: () => ok(null),
  },
  video: {
    label: "Video",
    icon: "i-lucide-video",
    defaults: () => ({ label: "Video", hideLabel: true, src: "" }),
    validate: () => ok(null),
  },
  pdf: {
    label: "PDF viewer",
    icon: "i-lucide-file-text",
    defaults: () => ({ label: "PDF", hideLabel: true, src: "", height: 520 }),
    validate: () => ok(null),
  },
  html: {
    label: "HTML",
    icon: "i-lucide-code",
    defaults: () => ({ label: "HTML", hideLabel: true, html: "", height: 240 }),
    validate: () => ok(null),
  },
  section: {
    label: "Collapsible section",
    icon: "i-lucide-list-collapse",
    defaults: () => ({ label: "Section" }),
    validate: () => ok(null),
  },
  divider: {
    label: "Divider",
    icon: "i-lucide-separator-horizontal",
    defaults: () => ({ label: "Divider", hideLabel: true }),
    validate: () => ok(null),
  },
};

const LAYOUT_TYPES = new Set<FieldType>(["heading", "statement", "banner", "image_block", "video", "pdf", "html", "section", "divider"]);
/** Takes an answer. */
export const isInput = (t: FieldType) => !LAYOUT_TYPES.has(t);
export const hasOptions = (t: FieldType) => t === "single_choice" || t === "multi_choice" || t === "dropdown" || t === "multi_select";
/** The answer is a list of option ids. */
export const isMulti = (t: FieldType) => t === "multi_choice" || t === "multi_select";
/** Types that carry an options list. */
export const takesOptions = (t: FieldType) => hasOptions(t) || t === "consent" || t === "ranking" || t === "matrix";
/** Answers are uploads. */
export const isUpload = (t: FieldType) => t === "file" || t === "signature" || t === "audio";
/** Types whose answers can be checked against a quiz key. */
export const isQuizzable = (t: FieldType) => hasOptions(t) || t === "short_text" || t === "number" || t === "yes_no";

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
/** Answers the team can correct. The rest are files, money, bookings or picks from live records. */
export const isCorrectable = (t: FieldType) => isInput(t) && !isUpload(t) && !["payment", "password", "schedule", "submission_picker", "record_picker"].includes(t);

export function displayAnswer(field: FormField, value: AnswerValue | undefined, files?: Map<string, FileRef>): string {
  if (value === null || value === undefined || value === "") return "";
  switch (field.type) {
    case "single_choice":
    case "dropdown":
      return optLabel(field, String(value));
    case "multi_choice":
    case "multi_select":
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
    case "date_range": {
      const r = value as DateRangeValue;
      return r.start ? `${r.start} to ${r.end}` : "";
    }
    case "datetime":
      return String(value).replace("T", " ");
    case "location": {
      const l = value as LocationValue;
      return `${l.lat}, ${l.lng}`;
    }
    case "rich_text":
      return stripMarkdown(String(value));
    case "password":
      return "Entered";
    case "social":
      return Object.values(value as Record<string, string>).join(", ");
    case "submission_picker":
    case "record_picker":
      return ((value as PickValue).items ?? []).map((i) => i.label || i.id).join(", ");
    case "schedule": {
      const v = value as ScheduleValue;
      return fmtSlot(v, field.schedule?.timezone ?? v.timezone);
    }
    case "payment": {
      const v = value as PaymentValue;
      return fmtMoney(v.amount, v.currency);
    }
    case "table":
      return ((value as TableValue).rows ?? [])
        .map((r) => (field.columns ?? []).flatMap((c) => (r[c.id] ? [`${c.label}: ${r[c.id]}`] : [])).join(", "))
        .join("; ");
    case "file":
    case "signature":
    case "audio":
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
    case "multi_select":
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
    case "submission_picker":
    case "record_picker":
      return (value as PickValue).items ?? [];
    case "table":
      return ((value as TableValue).rows ?? []).map((r) => Object.fromEntries((field.columns ?? []).map((c) => [c.label, r[c.id] ?? null])));
    default:
      return value;
  }
}

/** Types that need an account connected or a source picked before they do anything. */
export const NEEDS_SETUP = new Set<FieldType>(["submission_picker", "record_picker", "payment"]);
