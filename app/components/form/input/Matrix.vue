<script setup lang="ts">
import type { FormField, MatrixValue } from "#shared/forms/types";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const value = computed<MatrixValue>(() => (props.modelValue && typeof props.modelValue === "object" && !Array.isArray(props.modelValue) ? (props.modelValue as MatrixValue) : {}));
function checked(row: string, col: string) {
  const v = value.value[row];
  return Array.isArray(v) ? v.includes(col) : v === col;
}
function set(row: string, col: string) {
  if (props.disabled) return;
  const next = { ...value.value };
  if (props.field.multiPerRow) {
    const cur = Array.isArray(next[row]) ? (next[row] as string[]) : [];
    next[row] = cur.includes(col) ? cur.filter((c) => c !== col) : [...cur, col];
    if (!(next[row] as string[]).length) delete next[row];
  } else next[row] = col;
  emit("update:modelValue", next);
}
</script>

<template>
  <div :id="inputId" class="fw-matrix-wrap">
    <table class="fw-matrix">
      <thead>
        <tr>
          <th />
          <th v-for="c in field.columns" :key="c.id" scope="col">{{ c.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in field.options" :key="r.id">
          <td>{{ r.label }}</td>
          <td v-for="c in field.columns" :key="c.id">
            <input
              :type="field.multiPerRow ? 'checkbox' : 'radio'"
              :name="`${inputId}-${r.id}`"
              :checked="checked(r.id, c.id)"
              :disabled="disabled"
              :aria-label="`${r.label}: ${c.label}`"
              @change="set(r.id, c.id)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
