<script setup lang="ts">
// Everything typed into one box: short and long text, email, phone, links and numbers.
import type { FormField } from "#shared/forms/types";
import { TEXT_LIMIT } from "#shared/forms/fields";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; enter: []; blur: [] }>();

const text = computed(() => (typeof props.modelValue === "string" || typeof props.modelValue === "number" ? String(props.modelValue) : ""));
const maxLength = computed(() => (props.field.type === "short_text" || props.field.type === "long_text" ? (props.field.max ?? TEXT_LIMIT[props.field.type]) : undefined));
const attrs = computed(() => {
  switch (props.field.type) {
    case "email":
      return { type: "email", autocomplete: "email" };
    case "phone":
      return { type: "tel", autocomplete: "tel" };
    case "url":
    case "github":
      return { type: "url", autocomplete: "url", inputmode: "url" as const };
    case "number":
      return { type: "number", inputmode: "decimal" as const, min: props.field.min, max: props.field.max, step: props.field.step ?? "any" };
    default:
      return { type: "text", autocomplete: props.field.ref === "name" || props.field.ref === "full_name" ? "name" : "off" };
  }
});

function onInput(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  emit("update:modelValue", props.field.type === "number" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : v);
}
</script>

<template>
  <div v-if="field.type === 'long_text' || field.multiple">
    <textarea
      :id="inputId"
      class="fw-input"
      :rows="field.multiple ? 3 : undefined"
      :class="{ 'fw-links': field.multiple }"
      :inputmode="field.multiple ? 'url' : undefined"
      :value="text"
      :placeholder="field.multiple ? 'https://\nOne link per line' : field.placeholder"
      :maxlength="maxLength"
      :disabled="disabled"
      :aria-invalid="invalid"
      :aria-describedby="describedBy"
      :aria-required="field.required"
      @input="onInput"
      @blur="emit('blur')"
      @keydown.enter.meta.prevent="emit('enter')"
      @keydown.enter.ctrl.prevent="emit('enter')"
    />
    <div v-if="maxLength && text.length > maxLength * 0.8" class="fw-counter">{{ text.length }} / {{ maxLength }}</div>
  </div>
  <div v-else class="fw-affix">
    <span v-if="field.prefix" class="fw-affix-part">{{ field.prefix }}</span>
    <input
      :id="inputId"
      class="fw-input"
      v-bind="attrs"
      :value="text"
      :placeholder="field.placeholder"
      :maxlength="maxLength"
      :disabled="disabled"
      :aria-invalid="invalid"
      :aria-describedby="describedBy"
      :aria-required="field.required"
      @input="onInput"
      @blur="emit('blur')"
      @keydown.enter.prevent="emit('enter')"
    />
    <span v-if="field.suffix" class="fw-affix-part">{{ field.suffix }}</span>
  </div>
</template>
