<script setup lang="ts">
// A heading that folds away the fields after it.
import type { FormField } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";

defineProps<{ field: FormField; pipe: (text: string | undefined) => string }>();
const open = defineModel<boolean>("open", { required: true });
const id = useId();
</script>

<template>
  <section class="fw-section" :data-open="open || undefined">
    <button type="button" class="fw-section-head" :aria-expanded="open" :aria-controls="id" @click="open = !open">
      <span><span class="fw-md" v-html="renderMarkdown(pipe(field.label))" /><span v-if="field.help" class="fw-help fw-md" v-html="renderMarkdown(pipe(field.help))" /></span>
      <UIcon name="i-lucide-chevron-down" />
    </button>
    <div v-show="open" :id="id" class="fw-section-body"><slot /></div>
  </section>
</template>
