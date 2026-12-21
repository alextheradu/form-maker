<script setup lang="ts">
// Native select, or a type-to-filter combobox when the field is searchable (long lists).
import type { FormField } from "#shared/forms/types";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
const run = inject(RUN)!;
const value = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));
const current = computed(() => props.field.options?.find((o) => o.id === value.value));

const query = ref("");
const open = ref(false);
const active = ref(0);
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  const opts = props.field.options ?? [];
  return q ? opts.filter((o) => o.label.toLowerCase().includes(q)) : opts;
});
watch(query, () => (active.value = 0));
function choose(id: string) {
  emit("update:modelValue", id);
  emit("picked");
  open.value = false;
  query.value = "";
}
const closeSoon = () => setTimeout(() => (open.value = false), 150);
function onKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown") {
    open.value = true;
    active.value = Math.min(filtered.value.length - 1, active.value + 1);
    e.preventDefault();
  } else if (e.key === "ArrowUp") {
    active.value = Math.max(0, active.value - 1);
    e.preventDefault();
  } else if (e.key === "Enter" && open.value) {
    const o = filtered.value[active.value];
    if (o) choose(o.id);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === "Escape") open.value = false;
}
</script>

<template>
  <select
    v-if="!field.searchable"
    :id="inputId"
    class="fw-input"
    :value="value"
    :disabled="disabled"
    :aria-invalid="invalid"
    @change="
      emit('update:modelValue', ($event.target as HTMLSelectElement).value);
      emit('picked');
    "
  >
    <option value="">{{ field.placeholder || run.labels.choose }}</option>
    <option v-for="o in field.options" :key="o.id" :value="o.id">{{ o.label }}</option>
  </select>
  <div v-else class="fw-combo">
    <input
      :id="inputId"
      class="fw-input"
      role="combobox"
      :aria-expanded="open"
      autocomplete="off"
      :disabled="disabled"
      :placeholder="current?.label ?? (field.placeholder || run.labels.choose)"
      :value="open ? query : (current?.label ?? '')"
      @focus="open = true"
      @blur="closeSoon"
      @input="
        query = ($event.target as HTMLInputElement).value;
        open = true;
      "
      @keydown="onKey"
    />
    <div v-if="open" class="fw-combo-list" role="listbox">
      <button v-for="(o, i) in filtered.slice(0, 200)" :key="o.id" type="button" role="option" :aria-selected="o.id === value" :class="{ active: i === active }" @mousedown.prevent="choose(o.id)">
        {{ o.label }}
      </button>
      <div v-if="!filtered.length" class="fw-combo-empty">No matches</div>
    </div>
  </div>
</template>
