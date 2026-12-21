<script setup lang="ts">
// Yes/no, opinion scales, and ratings with stars, hearts, thumbs or numbers.
import type { FormField } from "#shared/forms/types";
import { ratingMax, scaleRange } from "#shared/forms/fields";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
// Lucide outlines, inlined so picked ones can be filled in.
const ICONS = {
  star: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z",
  heart: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676a.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
  thumb: "M15 5.88L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88M7 10v12",
};
const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const icon = computed(() => (props.field.icon && props.field.icon !== "number" ? ICONS[props.field.icon] : null));
const range = computed(() => {
  const [lo, hi] = props.field.type === "scale" ? scaleRange(props.field) : [1, ratingMax(props.field)];
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
});
const hover = ref<number | null>(null);
const filled = computed(() => hover.value ?? (typeof props.modelValue === "number" ? props.modelValue : 0));

function pick(v: unknown) {
  if (props.disabled) return;
  emit("update:modelValue", props.modelValue === v && !props.field.required ? null : v);
  emit("picked");
}
defineExpose({
  key(k: string) {
    if (props.field.type === "yes_no") {
      const hit = YES_NO.find((o) => o.value[0] === k.toLowerCase());
      if (hit) pick(hit.value);
    } else if (range.value.includes(Number(k))) pick(Number(k));
  },
});
</script>

<template>
  <div v-if="field.type === 'yes_no'" :id="inputId" class="fw-choices" style="--fw-cols: 2" role="radiogroup" :aria-labelledby="`${inputId}-label`">
    <label v-for="o in YES_NO" :key="o.value" class="fw-choice" :data-selected="modelValue === o.value || undefined">
      <input type="radio" :name="inputId" :checked="modelValue === o.value" :disabled="disabled" @change="pick(o.value)" />
      <span class="fw-choice-row"><span class="fw-choice-mark" aria-hidden="true" /><span class="fw-choice-label">{{ o.label }}</span></span>
    </label>
  </div>
  <div v-else>
    <div v-if="field.type === 'rating' && icon" :id="inputId" class="fw-rating" role="radiogroup" :aria-labelledby="`${inputId}-label`" @mouseleave="hover = null">
      <button v-for="n in range" :key="n" type="button" role="radio" :aria-checked="modelValue === n" :aria-label="`${n} of ${range.length}`" :class="{ on: n <= filled }" :disabled="disabled" @mouseenter="hover = n" @click="pick(n)"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg></button>
    </div>
    <div v-else :id="inputId" class="fw-scale" role="radiogroup" :aria-labelledby="`${inputId}-label`">
      <button v-for="n in range" :key="n" type="button" role="radio" :aria-checked="modelValue === n" :disabled="disabled" @click="pick(n)">{{ n }}</button>
    </div>
    <div v-if="field.minLabel || field.maxLabel" class="fw-scale-labels"><span>{{ field.minLabel }}</span><span>{{ field.maxLabel }}</span></div>
  </div>
</template>
