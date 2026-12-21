<script setup lang="ts">
// Rows people add themselves, with a typed cell per column.
import type { FormField, TableValue } from "#shared/forms/types";
import { TABLE_ROWS_MAX } from "#shared/forms/fields";
import { FIELD_EDIT, RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [TableValue] }>();
const run = inject(RUN)!;
const edit = inject(FIELD_EDIT, null);
const columns = computed(() => props.field.columns ?? []);
const limit = computed(() => Math.min(props.field.max || TABLE_ROWS_MAX, TABLE_ROWS_MAX));
const rows = computed(() => {
  const saved = (props.modelValue as Partial<TableValue> | null)?.rows ?? [];
  return saved.length ? saved : Array.from({ length: Math.max(1, props.field.min ?? 1) }, () => ({}) as Record<string, string>);
});
const save = (next: Record<string, string>[]) => emit("update:modelValue", { rows: next });
const setCell = (row: number, column: string, value: string) => save(rows.value.map((r, i) => (i === row ? { ...r, [column]: value } : r)));
const typeOf = (kind?: string) => (kind === "number" ? "number" : kind === "date" ? "date" : "text");
</script>

<template>
  <div>
    <div class="fw-table-wrap">
      <table :id="inputId" class="fw-table">
        <thead>
          <tr>
            <th v-for="c in columns" :key="c.id" scope="col">
              <InlineText v-if="edit" plain :model-value="c.label" placeholder="Column" :autofocus="edit.focusId.value === c.id" @update:model-value="edit.rename('columns', c.id, $event)" @enter="edit.add('columns', c.id)" @empty-backspace="edit.remove('columns', c.id)" />
              <template v-else>{{ c.label }}</template>
            </th>
            <th v-if="edit" class="fw-table-end"><button type="button" aria-label="Add column" @click.stop="edit.add('columns')"><UIcon name="i-lucide-plus" /></button></th>
            <th v-else-if="rows.length > 1" class="fw-table-end" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in rows" :key="i">
            <td v-for="c in columns" :key="c.id">
              <select v-if="c.kind === 'select'" :value="r[c.id] ?? ''" :aria-label="`${c.label}, row ${i + 1}`" :disabled="disabled" @change="setCell(i, c.id, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ run.labels.choose }}</option>
                <option v-for="o in c.choices" :key="o">{{ o }}</option>
              </select>
              <input v-else-if="c.kind === 'checkbox'" type="checkbox" :checked="r[c.id] === 'yes'" :aria-label="`${c.label}, row ${i + 1}`" :disabled="disabled" @change="setCell(i, c.id, ($event.target as HTMLInputElement).checked ? 'yes' : '')" />
              <input v-else :type="typeOf(c.kind)" step="any" :value="r[c.id] ?? ''" :aria-label="`${c.label}, row ${i + 1}`" :disabled="disabled" maxlength="1000" @input="setCell(i, c.id, ($event.target as HTMLInputElement).value)" />
            </td>
            <td v-if="edit" />
            <td v-else-if="rows.length > 1" class="fw-table-end"><button type="button" :aria-label="`Remove row ${i + 1}`" :disabled="disabled" @click="save(rows.filter((_, x) => x !== i))"><UIcon name="i-lucide-x" /></button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <button v-if="!disabled && rows.length < limit" type="button" class="fw-add-option" @click="run.static || save([...rows, {}])"><UIcon name="i-lucide-plus" /> Add row</button>
  </div>
</template>
