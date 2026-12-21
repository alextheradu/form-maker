<script setup lang="ts">
// A text area that takes markdown and references to answers.
const props = defineProps<{ label: string; placeholder?: string; rows?: number; description?: string }>();
const model = defineModel<string | undefined>();
const area = useTemplateRef("area");
function insert(token: string) {
  const el = area.value?.textareaRef;
  const text = model.value ?? "";
  const at = el?.selectionStart ?? text.length;
  model.value = text.slice(0, at) + token + text.slice(el?.selectionEnd ?? at);
}
</script>

<template>
  <UFormField :label="props.label" :description="description">
    <template #hint><EditorReferenceMenu @pick="insert" /></template>
    <UTextarea ref="area" :model-value="model ?? ''" autoresize :rows="rows ?? 2" :maxrows="10" :placeholder="placeholder" @update:model-value="model = String($event) || undefined" />
  </UFormField>
</template>
