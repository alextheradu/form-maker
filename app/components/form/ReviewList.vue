<script setup lang="ts">
// The review page: every answer so far, with a way back to change it.
import type { Answers, FileRef, FormField } from "#shared/forms/types";
import { displayAnswer, isInput } from "#shared/forms/fields";
import { empty, type PathStep } from "#shared/forms/logic";
import { stripMarkdown } from "#shared/forms/markdown";

const props = defineProps<{ steps: PathStep[]; answers: Answers; files: Map<string, FileRef>; pipe: (text: string | undefined) => string }>();
defineEmits<{ edit: [pageId: string, fieldId: string] }>();
const groups = computed(() =>
  props.steps
    .map((s) => ({ page: s.page, fields: s.fields.filter((f) => isInput(f.type) && f.type !== "hidden") }))
    .filter((g) => g.fields.length),
);
const answer = (f: FormField) => (empty(props.answers[f.id]) ? "" : displayAnswer(f, props.answers[f.id], props.files));
</script>

<template>
  <div class="fw-review">
    <section v-for="g in groups" :key="g.page.id">
      <h3 v-if="g.page.title">{{ pipe(g.page.title) }}</h3>
      <dl>
        <div v-for="f in g.fields" :key="f.id">
          <dt>{{ stripMarkdown(pipe(f.label)) }}</dt>
          <dd :class="{ blank: !answer(f) }">{{ answer(f) || "Not answered" }}</dd>
          <button type="button" class="fw-link-btn" :aria-label="`Edit ${f.label}`" @click="$emit('edit', g.page.id, f.id)">Edit</button>
        </div>
      </dl>
    </section>
  </div>
</template>
