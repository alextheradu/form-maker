<script setup lang="ts">
// One question: label, help, the input for its type, and its error. The editor fills the `label`
// and `help` slots with text you can edit in place.
import type { FormField } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";
import { isInput } from "#shared/forms/fields";
import Block from "./Block.vue";
import Address from "./input/Address.vue";
import Audio from "./input/Audio.vue";
import Availability from "./input/Availability.vue";
import Checkbox from "./input/Checkbox.vue";
import Choice from "./input/Choice.vue";
import Dates from "./input/Dates.vue";
import Dropdown from "./input/Dropdown.vue";
import Files from "./input/Files.vue";
import Location from "./input/Location.vue";
import Matrix from "./input/Matrix.vue";
import Password from "./input/Password.vue";
import Payment from "./input/Payment.vue";
import Picker from "./input/Picker.vue";
import Ranking from "./input/Ranking.vue";
import Scale from "./input/Scale.vue";
import Schedule from "./input/Schedule.vue";
import Signature from "./input/Signature.vue";
import Slider from "./input/Slider.vue";
import Social from "./input/Social.vue";
import Table from "./input/Table.vue";
import Text from "./input/Text.vue";
import Timezone from "./input/Timezone.vue";
import { RUN } from "./context";

const props = defineProps<{
  field: FormField;
  modelValue: unknown;
  error?: string | null;
  locked?: boolean;
  number?: number | null;
  /** Fills in {{piping}} in labels and help. */
  pipe: (text: string | undefined) => string;
}>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: []; enter: []; blur: [] }>();
const run = inject(RUN)!;

const f = computed(() => props.field);
const inputId = computed(() => `fwf-${f.value.id}`);
const errorId = computed(() => `${inputId.value}-error`);
const label = computed(() => renderMarkdown(props.pipe(f.value.label)));
const help = computed(() => (f.value.help ? renderMarkdown(props.pipe(f.value.help)) : ""));
/** A lone checkbox or switch carries the question beside it. */
const inlineLabel = computed(() => f.value.type === "consent" && !f.value.options?.length);

/** The formatting editor is big, so it only loads on forms that use it. */
const RichText = defineAsyncComponent(() => import("./input/RichText.vue"));
const INPUTS: Partial<Record<FormField["type"], Component>> = {
  single_choice: Choice,
  multi_choice: Choice,
  dropdown: Dropdown,
  multi_select: Dropdown,
  yes_no: Scale,
  scale: Scale,
  rating: Scale,
  slider: Slider,
  date: Dates,
  time: Dates,
  datetime: Dates,
  date_range: Dates,
  color: Dates,
  ranking: Ranking,
  matrix: Matrix,
  table: Table,
  file: Files,
  signature: Signature,
  audio: Audio,
  address: Address,
  location: Location,
  availability: Availability,
  timezone: Timezone,
  rich_text: RichText,
  password: Password,
  social: Social,
  submission_picker: Picker,
  record_picker: Picker,
  schedule: Schedule,
  payment: Payment,
};
const input = computed(() => (f.value.type === "consent" ? (f.value.options?.length ? Choice : Checkbox) : (INPUTS[f.value.type] ?? Text)));
/** Inputs made of one native control, which a <label for> can point at. */
const labelTarget = computed(() => (input.value === Text || ["slider", "date", "time", "datetime", "timezone", "color", "dropdown", "multi_select", "password", "submission_picker", "record_picker"].includes(f.value.type) ? inputId.value : undefined));

const control = ref<{ key?: (k: string) => void } | null>(null);
defineExpose({
  key: (k: string) => control.value?.key?.(k),
  focus: () => document.getElementById(inputId.value)?.focus(),
});
</script>

<template>
  <Block v-if="!isInput(f.type)" :field="f" :pipe="pipe">
    <template v-if="$slots.label" #label><slot name="label" /></template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
  </Block>
  <div v-else class="fw-field fw-has-input" :class="[f.width && `fw-w-${f.width}`, { 'fw-invalid': !!error, 'fw-inline-label': inlineLabel }]" :data-field="f.id">
    <div v-if="!f.hideLabel && !inlineLabel" class="fw-label-wrap">
      <component :is="labelTarget && !$slots.label ? 'label' : 'div'" :id="`${inputId}-label`" class="fw-label" :for="$slots.label ? undefined : labelTarget">
        <span v-if="number" class="fw-number">{{ number }}.</span>
        <slot name="label"><span class="fw-md" v-html="label" /></slot>
        <span v-if="f.required" class="fw-required" :title="run.labels.required" aria-hidden="true">*</span>
      </component>
      <slot name="help"><div v-if="help" :id="`${inputId}-help`" class="fw-help fw-md" v-html="help" /></slot>
    </div>

    <component
      :is="input"
      ref="control"
      :field="f"
      :model-value="modelValue"
      :disabled="locked"
      :input-id="inputId"
      :invalid="!!error"
      :described-by="[error && errorId, help && `${inputId}-help`].filter(Boolean).join(' ') || undefined"
      @update:model-value="emit('update:modelValue', $event)"
      @picked="emit('picked')"
      @enter="emit('enter')"
      @blur="emit('blur')"
    >
      <template v-if="inlineLabel" #default>
        <slot name="label"><span class="fw-md" v-html="label" /></slot>
        <span v-if="f.required" class="fw-required" aria-hidden="true">*</span>
      </template>
    </component>
    <slot v-if="inlineLabel" name="help"><div v-if="help" class="fw-help fw-md" v-html="help" /></slot>

    <div v-if="locked" class="fw-locked-note">From your Hack Club account</div>
    <div v-if="error" :id="errorId" class="fw-error" role="alert">{{ error }}</div>
  </div>
</template>
