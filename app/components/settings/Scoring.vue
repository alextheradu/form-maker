<script setup lang="ts">
import { allFields } from "#shared/forms/logic";
import { FIELDS, isInput } from "#shared/forms/fields";
import { WEIGHTS } from "#shared/forms/scoring";

const { form } = useFormAdmin();
const { scoring, rate } = useScoring();
const questions = computed(() => allFields(form.value!.definition).filter((f) => isInput(f.type) && !["hidden", "password"].includes(f.type)));
const count = computed(() => questions.value.filter((f) => scoring.value[f.id]).length);
</script>

<template>
  <SettingsGroup title="Scoring" :description="count ? 'Reviewers rate each of these out of 5. The average of them all is the total people are ranked by.' : 'Pick the answers reviewers should rate. With none picked, they give one score for the whole response.'">
    <ul class="-my-2 divide-y divide-default">
      <li v-for="f in questions" :key="f.id" class="grid gap-2 py-2.5">
        <div class="flex min-h-8 items-center gap-3">
          <UCheckbox :model-value="!!scoring[f.id]" class="min-w-0 flex-1" :ui="{ wrapper: 'min-w-0', label: 'truncate font-normal' }" :label="plain(f.label)" @update:model-value="rate(f.id, $event ? {} : null)" />
          <USelect v-if="scoring[f.id]" :model-value="scoring[f.id]!.weight" size="sm" class="w-32" :items="WEIGHTS" :aria-label="`How much ${plain(f.label)} counts`" @update:model-value="rate(f.id, { weight: $event })" />
          <UIcon v-else :name="FIELDS[f.type].icon" class="size-4 text-dimmed" />
        </div>
        <div v-if="scoring[f.id]" class="pl-6"><UInput :model-value="scoring[f.id]!.rubric ?? ''" size="sm" class="w-full" placeholder="What to look for (only reviewers see this)" :aria-label="`What to look for in ${plain(f.label)}`" @update:model-value="rate(f.id, { rubric: String($event) || undefined })" /></div>
      </li>
    </ul>
    <p class="text-sm text-muted">Changes apply right away, including to responses you already have. <NuxtLink :to="`/forms/${form!.id}/results?tab=ranking`" class="text-primary hover:underline">See the ranking</NuxtLink></p>
  </SettingsGroup>
</template>
