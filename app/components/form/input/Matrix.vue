<script setup lang="ts">
import type { FormField, MatrixValue } from "#shared/forms/types";
import { FIELD_EDIT } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [MatrixValue] }>();
const edit = inject(FIELD_EDIT, null);
const value = computed<MatrixValue>(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as MatrixValue) : {}));
const picks = (row: string) => [value.value[row] ?? []].flat();

function toggle(row: string, col: string) {
  if (props.disabled) return;
  const { [row]: _, ...rest } = value.value;
  if (!props.field.multiPerRow) return emit("update:modelValue", { ...rest, [row]: col });
  const next = picks(row).includes(col) ? picks(row).filter((c) => c !== col) : [...picks(row), col];
  emit("update:modelValue", next.length ? { ...rest, [row]: next } : rest);
}
</script>

<template>
  <div>
    <div class="fw-table-wrap">
      <table :id="inputId" class="fw-matrix">
        <thead>
          <tr>
            <td />
            <th v-for="c in field.columns" :key="c.id" scope="col">
              <InlineText v-if="edit" plain :model-value="c.label" placeholder="Column" :autofocus="edit.focusId.value === c.id" @update:model-value="edit.rename('columns', c.id, $event)" @enter="edit.add('columns', c.id)" @empty-backspace="edit.remove('columns', c.id)" />
              <template v-else>{{ c.label }}</template>
            </th>
            <td v-if="edit" class="fw-table-end"><button type="button" aria-label="Add column" @click.stop="edit.add('columns')"><UIcon name="i-lucide-plus" /></button></td>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in field.options" :key="r.id">
            <th scope="row">
              <InlineText v-if="edit" plain :model-value="r.label" placeholder="Row" :autofocus="edit.focusId.value === r.id" @update:model-value="edit.rename('options', r.id, $event)" @enter="edit.add('options', r.id)" @empty-backspace="edit.remove('options', r.id)" />
              <template v-else>{{ r.label }}</template>
            </th>
            <td v-for="c in field.columns" :key="c.id">
              <label class="fw-matrix-cell" :data-selected="picks(r.id).includes(c.id) || undefined">
                <input :type="field.multiPerRow ? 'checkbox' : 'radio'" :name="`${inputId}-${r.id}`" :checked="picks(r.id).includes(c.id)" :disabled="disabled" :aria-label="`${r.label}: ${c.label}`" @change="toggle(r.id, c.id)" />
                <span class="fw-choice-mark" :class="{ square: field.multiPerRow }"><UIcon v-if="field.multiPerRow" name="i-lucide-check" /></span>
              </label>
            </td>
            <td v-if="edit" />
          </tr>
        </tbody>
      </table>
    </div>
    <button v-if="edit" type="button" class="fw-add-option" @click.stop="edit.add('options')"><UIcon name="i-lucide-plus" /> Add row</button>
  </div>
</template>
