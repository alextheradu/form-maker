<script setup lang="ts">
// Text edited in place. Shows rendered markdown until it's focused, then the plain source.
import { renderMarkdown } from "#shared/forms/markdown";

const props = withDefaults(defineProps<{ modelValue?: string; placeholder?: string; tag?: string; multiline?: boolean; plain?: boolean; autofocus?: boolean }>(), {
  modelValue: "",
  placeholder: "",
  tag: "div",
  multiline: false,
  plain: false,
  autofocus: false,
});
const emit = defineEmits<{ "update:modelValue": [string]; enter: []; emptyBackspace: []; focus: []; blur: [] }>();
const el = ref<HTMLElement | null>(null);
const focused = ref(false);

const PIPE = /\{\{\s*([\w.:-]+)\s*\}\}/g;
const rendered = computed(() => (props.plain ? "" : renderMarkdown(props.modelValue).replace(PIPE, '<span class="fw-pipe">$1</span>')));
const isPlain = computed(() => props.plain || rendered.value === `<p>${props.modelValue}</p>`);

function paint() {
  if (!el.value) return;
  if (focused.value || isPlain.value) {
    if (el.value.innerText !== props.modelValue) el.value.textContent = props.modelValue;
  } else el.value.innerHTML = rendered.value;
}
onMounted(() => {
  paint();
  if (props.autofocus) focus(true);
});
watch(
  () => props.modelValue,
  () => {
    if (!focused.value || el.value?.innerText !== props.modelValue) paint();
  },
);

function focus(select = false) {
  el.value?.focus();
  const range = document.createRange();
  range.selectNodeContents(el.value!);
  if (!select) range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}
defineExpose({ focus });

function onFocus() {
  focused.value = true;
  if (!isPlain.value) {
    el.value!.textContent = props.modelValue;
    nextTick(() => focus());
  }
  emit("focus");
}
function onBlur() {
  focused.value = false;
  paint();
  emit("blur");
}
function onInput() {
  const text = el.value!.innerText.replace(/\u00a0/g, " ");
  // Browsers leave a lone line break behind when everything is deleted.
  const clean = props.multiline ? text.replace(/\n$/, "") : text.replace(/\n/g, " ");
  if (!clean.trim()) el.value!.textContent = "";
  emit("update:modelValue", clean.trim() ? clean : "");
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") return el.value?.blur();
  if (e.key === "Backspace" && !props.modelValue) {
    e.preventDefault();
    return emit("emptyBackspace");
  }
  if (e.key !== "Enter" || e.isComposing) return;
  if (props.multiline && !e.metaKey && !e.ctrlKey) return;
  e.preventDefault();
  emit("enter");
}
</script>

<template>
  <component
    :is="tag"
    ref="el"
    class="inline-text"
    :class="{ 'fw-md': !plain }"
    contenteditable="plaintext-only"
    role="textbox"
    :aria-multiline="multiline"
    :aria-label="placeholder"
    :data-placeholder="placeholder"
    :data-empty="!modelValue || undefined"
    spellcheck="true"
    @focus="onFocus"
    @blur="onBlur"
    @input="onInput"
    @keydown.stop="onKeydown"
  />
</template>

<style>
.inline-text {
  outline: none;
  cursor: text;
  min-width: 1ch;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.inline-text[data-empty]::before {
  content: attr(data-placeholder);
  opacity: 0.4;
  pointer-events: none;
}
.inline-text .fw-pipe {
  padding: 0 0.35em;
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  font-size: 0.92em;
}
</style>
