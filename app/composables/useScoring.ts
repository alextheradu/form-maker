// Which answers reviewers rate. Kept with the settings, so changes apply right away and to
// responses that are already in.
import type { Scoring } from "#shared/forms/types";
import { scoringOf } from "#shared/forms/scoring";

export function useScoring() {
  const { form } = useFormAdmin();
  const scoring = computed(() => scoringOf(form.value!.definition, form.value!.settings));
  /** Changes how one question is rated, or with null stops rating it. */
  function rate(fieldId: string, patch: Partial<Scoring[string]> | null) {
    const { [fieldId]: before, ...rest } = scoring.value;
    form.value!.settings.scoring = patch ? { ...rest, [fieldId]: { weight: 1, ...before, ...patch } } : rest;
  }
  return { scoring, rate };
}
