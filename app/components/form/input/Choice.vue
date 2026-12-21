<script setup lang="ts">
// Single choice (radio), checkboxes, and consent statements. Styles: list, buttons, cards, pills.
import type { FormField } from "#shared/forms/types";
import { OTHER_PREFIX } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; multi: boolean; disabled?: boolean; inputId: string; styleOverride?: string | null }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
const run = inject(RUN)!;

// Randomized order is fixed once per visit (so options don't jump around); options added or removed
// later (in the builder) still show up. Without randomize, the field's own order is used as is.
const shuffled = ref<string[]>([]);
onMounted(() => {
  if (!props.field.randomize) return;
  const ids = (props.field.options ?? []).map((o) => o.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  shuffled.value = ids;
});
const options = computed(() => {
  const opts = props.field.options ?? [];
  if (!props.field.randomize || !shuffled.value.length) return opts;
  const byId = new Map(opts.map((o) => [o.id, o]));
  const ordered = shuffled.value.map((id) => byId.get(id)).filter((o): o is NonNullable<typeof o> => !!o);
  return [...ordered, ...opts.filter((o) => !shuffled.value.includes(o.id))];
});
const selected = computed<string[]>(() => (props.multi ? (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []) : typeof props.modelValue === "string" && props.modelValue ? [props.modelValue] : []));
const otherValue = computed(() => selected.value.find((v) => v.startsWith(OTHER_PREFIX)));
const otherText = ref(otherValue.value?.slice(OTHER_PREFIX.length) ?? "");
const otherOn = ref(!!otherValue.value);
watch(otherValue, (v) => {
  if (v !== undefined && v.slice(OTHER_PREFIX.length) !== otherText.value) otherText.value = v.slice(OTHER_PREFIX.length);
});
const style = computed(() => props.styleOverride ?? props.field.choiceStyle ?? "list");
const consent = computed(() => props.field.type === "consent");

function toggle(id: string) {
  if (props.disabled) return;
  if (props.multi) {
    const cur = selected.value.filter((v) => !v.startsWith(OTHER_PREFIX));
    const next = cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id];
    if (props.field.max && !consent.value && next.length > props.field.max) return;
    emit("update:modelValue", otherOn.value ? [...next, OTHER_PREFIX + otherText.value] : next);
  } else {
    otherOn.value = false;
    emit("update:modelValue", selected.value[0] === id && !props.field.required ? "" : id);
    emit("picked");
  }
}
function toggleOther() {
  if (props.disabled) return;
  otherOn.value = !otherOn.value;
  syncOther();
}
function syncOther() {
  const val = OTHER_PREFIX + otherText.value;
  if (props.multi) {
    const cur = selected.value.filter((v) => !v.startsWith(OTHER_PREFIX));
    emit("update:modelValue", otherOn.value ? [...cur, val] : cur);
  } else emit("update:modelValue", otherOn.value ? val : "");
}
const letter = (i: number) => String.fromCharCode(65 + i);
const keyed = computed(() => run.keyed && options.value.length <= 26);
defineExpose({
  key(k: string) {
    const i = k.toUpperCase().charCodeAt(0) - 65;
    if (i >= 0 && i < options.value.length) toggle(options.value[i]!.id);
    else if (props.field.allowOther && i === options.value.length) toggleOther();
  },
});
const cols = computed(() => (style.value === "pills" ? undefined : props.field.choiceColumns ?? (options.value.some((o) => o.image) ? 3 : 1)));
</script>

<template>
  <div :id="inputId" class="fw-choices" :class="`style-${style}`" :style="cols ? { '--fw-cols': cols } : undefined" :role="multi ? 'group' : 'radiogroup'">
    <label v-for="(o, i) in options" :key="o.id" class="fw-choice" :class="{ 'has-image': o.image }" :data-selected="selected.includes(o.id) || undefined">
      <input :type="multi ? 'checkbox' : 'radio'" :name="inputId" :checked="selected.includes(o.id)" :disabled="disabled" @change="toggle(o.id)" />
      <img v-if="o.image" class="fw-choice-image" :src="o.image" alt="" loading="lazy" />
      <span v-if="o.image" class="fw-choice-row">
        <span v-if="keyed" class="fw-choice-key">{{ letter(i) }}</span>
        <span v-else class="fw-choice-mark" :class="{ square: multi }" />
        <span class="fw-choice-label">{{ o.label }}</span>
      </span>
      <template v-else>
        <span v-if="keyed" class="fw-choice-key">{{ letter(i) }}</span>
        <span v-else class="fw-choice-mark" :class="{ square: multi }" />
        <span v-if="consent" class="fw-choice-label fw-md" v-html="renderMarkdown(o.label)" />
        <span v-else class="fw-choice-label">{{ o.label }}</span>
      </template>
    </label>
    <label v-if="field.allowOther" class="fw-choice" :data-selected="otherOn || undefined">
      <input :type="multi ? 'checkbox' : 'radio'" :name="inputId" :checked="otherOn" :disabled="disabled" @change="toggleOther" />
      <span v-if="keyed" class="fw-choice-key">{{ letter(options.length) }}</span>
      <span v-else class="fw-choice-mark" :class="{ square: multi }" />
      <span class="fw-choice-label">{{ run.labels.other }}</span>
    </label>
  </div>
  <input
    v-if="field.allowOther && otherOn"
    v-model="otherText"
    class="fw-input fw-choice-other"
    :placeholder="`${run.labels.other}…`"
    :disabled="disabled"
    maxlength="200"
    @input="syncOther"
  />
</template>
