<script setup lang="ts">
// Native pickers: date, time, date and time, date range, color.
import type { DateRangeValue, FormField } from "#shared/forms/types";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const text = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));
const range = computed(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as Partial<DateRangeValue>) : {}));
const type = computed(() => ({ datetime: "datetime-local", time: "time" })[props.field.type as string] ?? "date");
const limit = (day: string | undefined, time: string) => (props.field.type === "time" || !day ? undefined : props.field.type === "datetime" ? `${day}T${time}` : day);
const value = (e: Event) => (e.target as HTMLInputElement).value;
const setRange = (key: "start" | "end", v: string) => emit("update:modelValue", { start: range.value.start ?? "", end: range.value.end ?? "", [key]: v });
</script>

<template>
  <div v-if="field.type === 'color'" class="fw-color-row">
    <input :id="inputId" type="color" :value="text || '#888888'" :disabled="disabled" @input="emit('update:modelValue', value($event))" />
    <span>{{ text || "Pick a color" }}</span>
  </div>
  <div v-else-if="field.type === 'date_range'" class="fw-range">
    <input :id="inputId" class="fw-input" type="date" aria-label="Start date" :value="range.start" :min="field.minDate" :max="range.end || field.maxDate" :disabled="disabled" :aria-invalid="invalid" @input="setRange('start', value($event))" />
    <span aria-hidden="true">to</span>
    <input class="fw-input" type="date" aria-label="End date" :value="range.end" :min="range.start || field.minDate" :max="field.maxDate" :disabled="disabled" :aria-invalid="invalid" @input="setRange('end', value($event))" />
  </div>
  <input
    v-else
    :id="inputId"
    class="fw-input"
    :type="type"
    :value="text"
    :min="limit(field.minDate, '00:00')"
    :max="limit(field.maxDate, '23:59')"
    :disabled="disabled"
    :aria-invalid="invalid"
    :aria-describedby="describedBy"
    @input="emit('update:modelValue', value($event))"
  />
</template>
