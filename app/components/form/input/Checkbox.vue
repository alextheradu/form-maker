<script setup lang="ts">
// A single checkbox or switch with the question beside it.
import type { FormField } from "#shared/forms/types";

defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [boolean] }>();
</script>

<template>
  <label class="fw-check" :data-selected="modelValue === true || undefined">
    <input
      :id="inputId"
      type="checkbox"
      :role="field.toggle ? 'switch' : undefined"
      :checked="modelValue === true"
      :disabled="disabled"
      :aria-invalid="invalid"
      :aria-describedby="describedBy"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span v-if="field.toggle" class="fw-switch" aria-hidden="true" />
    <span v-else class="fw-choice-mark square" aria-hidden="true"><UIcon name="i-lucide-check" /></span>
    <span class="fw-choice-label"><slot /></span>
  </label>
</template>
