// Reviewer scoring. Organizers pick which answers get rated; reviewers rate each in half stars. A
// response's total is the average for each question across reviewers, then across questions by weight.

import { walk } from "./logic";
import { isInput } from "./fields";
import type { Answers, FormDefinition, FormField, FormSettings, Respondent, Scoring } from "./types";

/** Rating for one question, keyed by field id. */
export type ScoreParts = Record<string, number>;

export const isHalfStar = (v: number) => Number.isFinite(v) && v >= 0.5 && v <= 5 && Number.isInteger(v * 2);

export const scoredFields = (def: FormDefinition): FormField[] => def.pages.flatMap((p) => p.fields).filter((f) => f.scored);

export const WEIGHTS: { label: string; value: 1 | 2 | 3 }[] = [
  { label: "Counts once", value: 1 },
  { label: "Counts double", value: 2 },
  { label: "Counts triple", value: 3 },
];

/** What's rated right now, from the settings or, before anyone touched those, from the questions. */
export const scoringOf = (def: FormDefinition, settings: Pick<FormSettings, "scoring">): Scoring =>
  settings.scoring ?? Object.fromEntries(scoredFields(def).map((f) => [f.id, { weight: weightOf(f), ...(f.rubric ? { rubric: f.rubric } : {}) }]));

/** A version's definition with the form's current scoring on it, so old responses follow new choices. */
export function withScoring(def: FormDefinition, settings: Pick<FormSettings, "scoring">): FormDefinition {
  if (!settings.scoring) return def;
  return {
    ...def,
    pages: def.pages.map((p) => ({
      ...p,
      fields: p.fields.map(({ scored: _s, rubric: _r, weight: _w, ...f }): FormField => {
        const how = settings.scoring![f.id];
        return how && isInput(f.type) ? { ...f, scored: true, ...how } : f;
      }),
    })),
  };
}

export const weightOf = (f: Pick<FormField, "weight">) => (f.weight === 2 || f.weight === 3 ? f.weight : 1) as 1 | 2 | 3;

/** Weighted average of the questions rated so far, to two decimals; null until one is rated. */
export function overallScore(def: FormDefinition, parts: ScoreParts): number | null {
  let sum = 0;
  let weights = 0;
  for (const f of scoredFields(def)) {
    const v = parts[f.id];
    if (typeof v !== "number" || !isHalfStar(v)) continue;
    sum += v * weightOf(f);
    weights += weightOf(f);
  }
  return weights ? Math.round((sum / weights) * 100) / 100 : null;
}

const mean = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100;

/** What all reviewers together make of a response. */
export function combineScores(def: FormDefinition, given: ScoreMeta[]): { total: number | null; parts: ScoreParts; reviewers: number } {
  const rated = given.map((m) => cleanParts(def, m.parts)).filter((p) => Object.keys(p).length);
  if (!rated.length) {
    // One score for the whole response.
    const scores = given.map((m) => m.score).filter((x): x is number => typeof x === "number" && x > 0);
    return { total: scores.length ? mean(scores) : null, parts: {}, reviewers: scores.length };
  }
  const parts: ScoreParts = {};
  let sum = 0;
  let weights = 0;
  for (const f of scoredFields(def)) {
    const xs = rated.flatMap((p) => p[f.id] ?? []);
    if (!xs.length) continue;
    parts[f.id] = mean(xs);
    sum += (xs.reduce((a, b) => a + b, 0) / xs.length) * weightOf(f);
    weights += weightOf(f);
  }
  return { total: Math.round((sum / weights) * 100) / 100, parts, reviewers: rated.length };
}

/** Only ratings for questions this version actually scores, in valid half steps. */
export function cleanParts(def: FormDefinition, raw: unknown): ScoreParts {
  const ids = new Set(scoredFields(def).map((f) => f.id));
  const out: ScoreParts = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (ids.has(k) && typeof v === "number" && isHalfStar(v)) out[k] = v;
  return out;
}

/** Settings that are nobody's business but the form's team. */
const PRIVATE = ["scored", "rubric", "weight", "identifying", "secret", "picker"] as const;

/** The definition the person filling it in gets. */
export function publicDefinition(def: FormDefinition): FormDefinition {
  return {
    ...def,
    pages: def.pages.map((p) => ({
      ...p,
      fields: p.fields.map((f) => {
        const rest = { ...f };
        for (const k of PRIVATE) delete rest[k];
        return rest;
      }),
    })),
  };
}

/** What a reviewer's score event carries. `blind` is true when it was given without seeing who they are. */
export type ScoreMeta = { score?: number; parts?: ScoreParts; blind?: boolean };

/** Has this reviewer finished with the response? Scored forms need every scored question they could see rated. */
export function reviewDone(def: FormDefinition, answers: Answers, respondent: Respondent, meta: ScoreMeta | null | undefined, opts: { blindOnly?: boolean } = {}): boolean {
  if (!meta || !meta.score) return false;
  if (opts.blindOnly && meta.blind !== true) return false;
  const visible = new Set(walk(def, answers, respondent).steps.flatMap((p) => p.fields.map((f) => f.id)));
  const need = scoredFields(def).filter((f) => visible.has(f.id));
  if (!need.length) return true;
  return need.every((f) => typeof meta.parts?.[f.id] === "number");
}

/** Swaps their name (whole words, any case) for a bar, so it can't slip through in what they wrote. */
export function redact(text: string, names: string[]) {
  const words = [...new Set(names.flatMap((n) => n.split(/[\s._@-]+/)).filter((w) => w.length >= 3))].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return text;
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`, "giu"), "▇▇▇");
}

/** Answers that point straight at who someone is. Blind review folds them away until you ask. */
export const IDENTIFYING_TYPES = new Set(["email", "phone", "github", "address", "url", "social", "file", "signature", "audio", "location", "hidden"]);
export const isIdentifying = (f: FormField) => f.identifying === true || IDENTIFYING_TYPES.has(f.type) || f.prefill?.source === "hca";
