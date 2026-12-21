// Reviewer scoring (from cont.d). Organizers tick "Score this" on questions; reviewers rate each of
// those answers in half stars, and the weighted average becomes that reviewer's overall score.

import { walk } from "./logic";
import type { Answers, FormDefinition, FormField, Respondent } from "./types";

/** Rating for one question, keyed by field id. */
export type ScoreParts = Record<string, number>;

export const isHalfStar = (v: number) => Number.isFinite(v) && v >= 0.5 && v <= 5 && Number.isInteger(v * 2);

export const scoredFields = (def: FormDefinition): FormField[] => def.pages.flatMap((p) => p.fields).filter((f) => f.scored);

export const weightOf = (f: Pick<FormField, "weight">) => (f.weight === 2 || f.weight === 3 ? f.weight : 1);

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

/** Only ratings for questions this version actually scores, in valid half steps. */
export function cleanParts(def: FormDefinition, raw: unknown): ScoreParts {
  const ids = new Set(scoredFields(def).map((f) => f.id));
  const out: ScoreParts = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (ids.has(k) && typeof v === "number" && isHalfStar(v)) out[k] = v;
  return out;
}

/** The definition the person filling it in gets: no rubric, scoring flags or quiz answers. */
export function publicDefinition(def: FormDefinition): FormDefinition {
  return {
    ...def,
    pages: def.pages.map((p) => ({
      ...p,
      fields: p.fields.map((f) => {
        if (f.scored === undefined && f.rubric === undefined && f.weight === undefined && f.identifying === undefined) return f;
        const rest = { ...f };
        delete rest.scored;
        delete rest.rubric;
        delete rest.weight;
        delete rest.identifying;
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
export const IDENTIFYING_TYPES = new Set(["email", "phone", "github", "address", "url", "file", "signature", "audio", "location", "hidden"]);
export const isIdentifying = (f: FormField) => f.identifying === true || IDENTIFYING_TYPES.has(f.type) || f.prefill?.source === "hca";
