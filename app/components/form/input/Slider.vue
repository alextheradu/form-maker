<script setup lang="ts">
import type { FormField } from "#shared/forms/types";
import { sliderRange } from "#shared/forms/fields";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [number] }>();
const range = computed(() => sliderRange(props.field));
const value = computed(() => (typeof props.modelValue === "number" ? props.modelValue : null));
const fill = computed(() => `${(((value.value ?? range.value.min) - range.value.min) / (range.value.max - range.value.min)) * 100}%`);
const show = (n: number) => `${props.field.prefix ?? ""}${n}${props.field.suffix ?? ""}`;
</script>

<template>
  <div class="fw-slider">
    <div class="fw-slider-row">
      <input
        :id="inputId"
        type="range"
        v-bind="range"
        :value="value ?? range.min"
        :disabled="disabled"
        :style="{ '--fw-fill': fill }"
        :aria-describedby="describedBy"
        @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
      />
      <output class="fw-slider-value" :for="inputId">{{ value === null ? "–" : show(value) }}</output>
    </div>
    <div class="fw-scale-labels"><span>{{ field.minLabel || show(range.min) }}</span><span>{{ field.maxLabel || show(range.max) }}</span></div>
  </div>
</template>
