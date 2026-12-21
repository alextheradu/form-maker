<script setup lang="ts">
// Multiple choice, checkboxes and lists of statements to tick.
import type { FormField } from "#shared/forms/types";
import { OTHER_PREFIX } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";
import { FIELD_EDIT, RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
const run = inject(RUN)!;
const edit = inject(FIELD_EDIT, null);
const multi = computed(() => props.field.type !== "single_choice");

// The random order is picked once per visit, so options don't jump around while answering.
const shuffled = ref<string[]>([]);
onMounted(() => {
  if (!props.field.randomize || edit) return;
  const ids = (props.field.options ?? []).map((o) => o.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  shuffled.value = ids;
});
const options = computed(() => {
  const list = props.field.options ?? [];
  return shuffled.value.length ? [...list].sort((a, b) => shuffled.value.indexOf(a.id) - shuffled.value.indexOf(b.id)) : list;
});

const selected = computed<string[]>(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : typeof props.modelValue === "string" && props.modelValue ? [props.modelValue] : []));
const isOther = (v: string) => v.startsWith(OTHER_PREFIX);
const other = computed(() => selected.value.find(isOther));

function toggle(id: string) {
  if (props.disabled) return;
  if (!multi.value) {
    emit("update:modelValue", selected.value[0] === id && !props.field.required ? "" : id);
    return emit("picked");
  }
  const next = selected.value.includes(id) ? selected.value.filter((v) => v !== id) : [...selected.value, id];
  if (props.field.type === "multi_choice" && props.field.max && next.length > props.field.max) return;
  emit("update:modelValue", next);
}
function setOther(text: string | null) {
  if (props.disabled) return;
  const value = text === null ? null : OTHER_PREFIX + text;
  if (multi.value) emit("update:modelValue", [...selected.value.filter((v) => !isOther(v)), ...(value === null ? [] : [value])]);
  else emit("update:modelValue", value ?? "");
}

const letter = (i: number) => String.fromCharCode(65 + i);
const keyed = computed(() => run.keyed && options.value.length < 26);
const columns = computed(() => (props.field.choiceStyle === "pills" ? undefined : (props.field.choiceColumns ?? (options.value.some((o) => o.image) ? 3 : 1))));
defineExpose({
  key(k: string) {
    const i = k.toUpperCase().charCodeAt(0) - 65;
    if (options.value[i]) toggle(options.value[i].id);
    else if (props.field.allowOther && i === options.value.length) setOther(other.value === undefined ? "" : null);
  },
});
</script>

<template>
  <div>
    <div
      :id="inputId"
      class="fw-choices"
      :class="field.choiceStyle && `style-${field.choiceStyle}`"
      :style="columns ? { '--fw-cols': columns } : undefined"
      :role="multi ? 'group' : 'radiogroup'"
      :aria-labelledby="`${inputId}-label`"
      :aria-invalid="invalid"
    >
      <component :is="edit ? 'div' : 'label'" v-for="(o, i) in options" :key="o.id" class="fw-choice" :class="{ 'has-image': o.image }" :data-selected="selected.includes(o.id) || undefined">
        <input v-if="!edit" :type="multi ? 'checkbox' : 'radio'" :name="inputId" :checked="selected.includes(o.id)" :disabled="disabled" @change="toggle(o.id)" />
        <img v-if="o.image" class="fw-choice-image" :src="o.image" alt="" loading="lazy" />
        <span class="fw-choice-row">
          <kbd v-if="keyed" class="fw-choice-key">{{ letter(i) }}</kbd>
          <span v-else class="fw-choice-mark" :class="{ square: multi }" aria-hidden="true"><UIcon v-if="multi" name="i-lucide-check" /></span>
          <InlineText
            v-if="edit"
            class="fw-choice-label"
            tag="span"
            :plain="field.type !== 'consent'"
            :model-value="o.label"
            placeholder="Option"
            :autofocus="edit.focusId.value === o.id"
            @update:model-value="edit.rename('options', o.id, $event)"
            @enter="edit.add('options', o.id)"
            @empty-backspace="edit.remove('options', o.id)"
          />
          <span v-else-if="field.type === 'consent'" class="fw-choice-label fw-md" v-html="renderMarkdown(o.label)" />
          <span v-else class="fw-choice-label">{{ o.label }}</span>
          <button v-if="edit && options.length > 1" type="button" class="fw-choice-remove" :aria-label="`Remove ${o.label}`" @click.stop="edit.remove('options', o.id)"><UIcon name="i-lucide-x" /></button>
        </span>
      </component>
      <label v-if="field.allowOther" class="fw-choice" :data-selected="other !== undefined || undefined">
        <input :type="multi ? 'checkbox' : 'radio'" :name="inputId" :checked="other !== undefined" :disabled="disabled" @change="setOther(other === undefined ? '' : null)" />
        <span class="fw-choice-row">
          <kbd v-if="keyed" class="fw-choice-key">{{ letter(options.length) }}</kbd>
          <span v-else class="fw-choice-mark" :class="{ square: multi }" aria-hidden="true"><UIcon v-if="multi" name="i-lucide-check" /></span>
          <span class="fw-choice-label">{{ run.labels.other }}</span>
        </span>
      </label>
    </div>
    <button v-if="edit" type="button" class="fw-add-option" @click.stop="edit.add('options')"><UIcon name="i-lucide-plus" /> Add option</button>
    <input
      v-if="other !== undefined"
      class="fw-input fw-choice-other"
      :value="other.slice(OTHER_PREFIX.length)"
      :placeholder="run.labels.other"
      :aria-label="run.labels.other"
      :disabled="disabled"
      maxlength="200"
      @input="setOther(($event.target as HTMLInputElement).value)"
    />
  </div>
</template>
