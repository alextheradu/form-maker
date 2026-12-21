<script setup lang="ts">
// Opinion scale / NPS, rating (stars, hearts, thumbs, numbers), yes/no.
import type { FormField } from "#shared/forms/types";
import { ratingMax, scaleRange } from "#shared/forms/fields";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
const pick = (v: unknown) => {
  if (props.disabled) return;
  emit("update:modelValue", props.modelValue === v && !props.field.required ? null : v);
  emit("picked");
};
const range = computed(() => {
  if (props.field.type === "scale") {
    const [lo, hi] = scaleRange(props.field);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }
  return Array.from({ length: ratingMax(props.field) }, (_, i) => i + 1);
});
const hover = ref<number | null>(null);
const shown = computed(() => hover.value ?? (typeof props.modelValue === "number" ? props.modelValue : 0));
const ICONS: Record<string, string> = { star: "★", heart: "♥", thumb: "👍" };
defineExpose({
  key(k: string) {
    if (props.field.type === "yes_no") {
      if (k.toLowerCase() === "y") pick("yes");
      if (k.toLowerCase() === "n") pick("no");
      return;
    }
    const n = Number(k);
    if (Number.isInteger(n) && range.value.includes(n)) pick(n);
  },
});
</script>

<template>
  <div v-if="field.type === 'yes_no'" :id="inputId" class="fw-yesno fw-choices style-buttons" role="radiogroup">
    <label class="fw-choice" :data-selected="modelValue === 'yes' || undefined">
      <input type="radio" :name="inputId" :checked="modelValue === 'yes'" :disabled="disabled" @change="pick('yes')" />
      <span class="fw-choice-label">Yes</span>
    </label>
    <label class="fw-choice" :data-selected="modelValue === 'no' || undefined">
      <input type="radio" :name="inputId" :checked="modelValue === 'no'" :disabled="disabled" @change="pick('no')" />
      <span class="fw-choice-label">No</span>
    </label>
  </div>
  <div v-else-if="field.type === 'scale'">
    <div :id="inputId" class="fw-scale" role="radiogroup">
      <button v-for="n in range" :key="n" type="button" role="radio" :aria-checked="modelValue === n" :disabled="disabled" @click="pick(n)">{{ n }}</button>
    </div>
    <div v-if="field.minLabel || field.maxLabel" class="fw-scale-labels">
      <span>{{ field.minLabel }}</span><span>{{ field.maxLabel }}</span>
    </div>
  </div>
  <div v-else :id="inputId" class="fw-rating" :class="`icon-${field.icon ?? 'star'}`" role="radiogroup" @mouseleave="hover = null">
    <button
      v-for="n in range"
      :key="n"
      type="button"
      role="radio"
      :aria-checked="modelValue === n"
      :aria-label="`${n} of ${range.length}`"
      :class="{ on: field.icon === 'number' ? modelValue === n : n <= shown }"
      :disabled="disabled"
      @mouseenter="hover = n"
      @click="pick(n)"
    >
      {{ field.icon === "number" ? n : ICONS[field.icon ?? "star"] }}
    </button>
  </div>
</template>
