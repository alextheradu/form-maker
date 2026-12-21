// Per-question aggregates for the Summary view (extends cont.d's). Pure.

import { displayAnswer, ratingMax, scaleRange } from "./fields";
import { BLOCKS, DAYS, fmtOffset, offsetMinutes } from "./time";
import { OTHER_PREFIX, type AnswerValue, type FormField, type MatrixValue } from "./types";

export type Bar = { label: string; n: number };

export type FieldSummary =
  | { kind: "choice"; answered: number; total: number; bars: Bar[]; multi: boolean }
  | { kind: "scale"; answered: number; total: number; bars: Bar[]; mean: number | null; median: number | null; minLabel?: string; maxLabel?: string; nps?: number | null }
  | { kind: "number"; answered: number; total: number; bars: Bar[]; mean: number | null; median: number | null; min: number | null; max: number | null }
  | { kind: "text"; answered: number; total: number; samples: string[]; avgLength: number }
  | { kind: "consent"; answered: number; total: number }
  | { kind: "ranking"; answered: number; total: number; bars: Bar[] }
  | { kind: "matrix"; answered: number; total: number; rows: string[]; columns: string[]; grid: number[][] }
  | { kind: "timezone"; answered: number; total: number; bars: Bar[] }
  | { kind: "availability"; answered: number; total: number; grid: number[][] }
  | { kind: "files"; answered: number; total: number }
  | { kind: "none" };

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
const isPresent = (v: AnswerValue | undefined) =>
  v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);

/** `values` are this field's answers across responses (undefined = unanswered or hidden). Newest first. */
export function summarize(field: FormField, values: (AnswerValue | undefined)[]): FieldSummary {
  const total = values.length;
  const present = values.filter(isPresent) as AnswerValue[];
  const answered = present.length;

  switch (field.type) {
    case "single_choice":
    case "dropdown":
    case "multi_choice":
    case "multi_select": {
      const counts = new Map((field.options ?? []).map((o) => [o.id, 0]));
      let other = 0;
      for (const v of present) {
        for (const pick of Array.isArray(v) ? v : [v]) {
          const key = String(pick);
          if (key.startsWith(OTHER_PREFIX)) other++;
          else if (counts.has(key)) counts.set(key, counts.get(key)! + 1);
        }
      }
      const bars = (field.options ?? []).map((o) => ({ label: o.label, n: counts.get(o.id) ?? 0 }));
      if (field.allowOther) bars.push({ label: "Other", n: other });
      return { kind: "choice", answered, total, bars, multi: field.type !== "single_choice" && field.type !== "dropdown" };
    }
    case "yes_no":
      return { kind: "choice", answered, total, multi: false, bars: [{ label: "Yes", n: present.filter((v) => v === "yes").length }, { label: "No", n: present.filter((v) => v === "no").length }] };
    case "scale":
    case "rating": {
      const [lo, hi] = field.type === "scale" ? scaleRange(field) : [1, ratingMax(field)];
      const nums = present.map(Number).filter(Number.isFinite);
      const bars = Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: String(lo + i), n: nums.filter((x) => x === lo + i).length }));
      // Net Promoter Score for 0–10 scales: % promoters (9–10) minus % detractors (0–6).
      const nps = field.type === "scale" && lo === 0 && hi === 10 && nums.length ? Math.round(((nums.filter((x) => x >= 9).length - nums.filter((x) => x <= 6).length) / nums.length) * 100) : null;
      return { kind: "scale", answered, total, bars, mean: mean(nums), median: median(nums), minLabel: field.minLabel, maxLabel: field.maxLabel, nps };
    }
    case "number":
    case "slider": {
      const nums = present.map(Number).filter(Number.isFinite);
      const min = nums.length ? Math.min(...nums) : null;
      const max = nums.length ? Math.max(...nums) : null;
      return { kind: "number", answered, total, bars: histogram(nums, min, max), mean: mean(nums), median: median(nums), min, max };
    }
    case "ranking": {
      // Average position (1 = top); shown as a score where higher is better.
      const opts = field.options ?? [];
      const bars = opts.map((o) => {
        const positions = present.flatMap((v) => (Array.isArray(v) && v.includes(o.id) ? [v.indexOf(o.id) + 1] : []));
        const avg = positions.length ? positions.reduce((a, b) => a + b, 0) / positions.length : 0;
        return { label: o.label, n: positions.length ? Math.round((opts.length + 1 - avg) * 100) / 100 : 0 };
      });
      return { kind: "ranking", answered, total, bars: bars.sort((a, b) => b.n - a.n) };
    }
    case "matrix": {
      const rows = field.options ?? [];
      const cols = field.columns ?? [];
      const grid = rows.map((r) =>
        cols.map((c) => present.filter((v) => {
          const cell = (v as MatrixValue)?.[r.id];
          return Array.isArray(cell) ? cell.includes(c.id) : cell === c.id;
        }).length),
      );
      return { kind: "matrix", answered, total, rows: rows.map((r) => r.label), columns: cols.map((c) => c.label), grid };
    }
    case "consent":
      if (field.options?.length) {
        const bars = field.options.map((o) => ({ label: o.label, n: present.filter((v) => Array.isArray(v) && v.includes(o.id)).length }));
        return { kind: "choice", answered, total, bars, multi: true };
      }
      return { kind: "consent", answered, total };
    case "timezone": {
      const byOffset = new Map<number, number>();
      for (const v of present) {
        const off = offsetMinutes(String(v));
        byOffset.set(off, (byOffset.get(off) ?? 0) + 1);
      }
      const bars = [...byOffset.entries()].sort((a, b) => a[0] - b[0]).map(([off, n]) => ({ label: fmtOffset(off), n }));
      return { kind: "timezone", answered, total, bars };
    }
    case "availability": {
      const grid = DAYS.map((d) => BLOCKS.map((b) => present.filter((v) => Array.isArray(v) && v.includes(`${d.key}-${b.key}`)).length));
      return { kind: "availability", answered, total, grid };
    }
    case "file":
    case "signature":
    case "audio":
      return { kind: "files", answered, total };
    case "heading":
    case "statement":
    case "banner":
    case "image_block":
    case "video":
    case "pdf":
    case "html":
    case "section":
    case "divider":
      return { kind: "none" };
    case "color": {
      const counts = new Map<string, number>();
      for (const v of present) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
      return { kind: "choice", answered, total, multi: false, bars: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([label, n]) => ({ label, n })) };
    }
    default: {
      const strings = present.map((v) => displayAnswer(field, v));
      const avgLength = strings.length ? Math.round(strings.reduce((a, s) => a + s.length, 0) / strings.length) : 0;
      return { kind: "text", answered, total, samples: strings.slice(0, 8), avgLength };
    }
  }
}

function histogram(nums: number[], min: number | null, max: number | null): Bar[] {
  if (!nums.length || min === null || max === null) return [];
  if (min === max) return [{ label: fmt(min), n: nums.length }];
  const integers = nums.every(Number.isInteger);
  const span = max - min;
  const buckets = integers && span < 10 ? span + 1 : Math.min(8, Math.max(3, Math.ceil(Math.sqrt(nums.length))));
  const width = integers && span < 10 ? 1 : span / buckets;
  return Array.from({ length: buckets }, (_, i) => {
    const from = min + i * width;
    const to = i === buckets - 1 ? max : from + width;
    const n = nums.filter((x) => (i === buckets - 1 ? x >= from && x <= to : x >= from && x < to)).length;
    return { label: integers && span < 10 ? fmt(from) : `${fmt(from)}–${fmt(to)}`, n };
  });
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Count per day for the last `days` days, oldest first. */
export function perDay(dates: Date[], days = 30, now = new Date()): Bar[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  const bars = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return { label: d.toISOString().slice(0, 10), n: 0 };
  });
  for (const d of dates) {
    const i = Math.floor((d.getTime() - start.getTime()) / 86_400_000);
    if (i >= 0 && i < days) bars[i]!.n++;
  }
  return bars;
}
