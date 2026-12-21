<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
const admin = useFormAdmin();
if (!admin.can("editor")) await navigateTo(`/forms/${admin.id}/results`, { replace: true });
const editor = useEditor();
const left = ref("fields");
const logicOpen = ref(false);
const variablesOpen = ref(false);
const canvas = useTemplateRef("canvas");

defineShortcuts({
  meta_z: { usingInput: false, handler: () => editor.undo() },
  meta_shift_z: { usingInput: false, handler: () => editor.redo() },
  meta_s: { usingInput: true, handler: () => admin.flush() },
  meta_b: { usingInput: true, handler: () => canvas.value?.openAdd() },
  meta_d: { usingInput: true, handler: () => editor.selectedId.value && editor.duplicateField(editor.selectedId.value) },
});
useEventListener(import.meta.client ? window : null, "keydown", (e: KeyboardEvent) => {
  const target = e.target as HTMLElement;
  if (target.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu]") || !editor.selectedId.value) return;
  if (e.key === "Delete" || e.key === "Backspace") editor.deleteField(editor.selectedId.value);
  else if (e.key === "Escape") editor.selectedId.value = null;
  else if (e.key === "ArrowDown") editor.step(1);
  else if (e.key === "ArrowUp") editor.step(-1);
  else return;
  e.preventDefault();
});
</script>

<template>
  <div class="flex h-full">
    <aside class="flex w-72 shrink-0 flex-col border-r border-default bg-default">
      <UTabs v-model="left" :items="[{ label: 'Fields', value: 'fields', icon: 'i-lucide-plus-square' }, { label: 'Theme', value: 'theme', icon: 'i-lucide-palette' }]" variant="link" color="neutral" size="sm" :content="false" :ui="{ list: 'px-2' }" />
      <div class="min-h-0 flex-1">
        <EditorPalette v-if="left === 'fields'" />
        <ThemePanel v-else v-model="editor.form.value.theme" :form-title="editor.form.value.title" />
      </div>
    </aside>
    <div class="flex min-w-0 flex-1 flex-col">
      <div class="min-h-0 flex-1"><ClientOnly><EditorCanvas ref="canvas" /></ClientOnly></div>
      <EditorPageStrip @logic="logicOpen = true" @variables="variablesOpen = true" />
    </div>
    <aside class="scroll-area w-80 shrink-0 border-l border-default bg-default">
      <EditorFieldSettings v-if="editor.selected.value" :key="editor.selected.value.id" :field="editor.selected.value" />
      <EditorScreenSettings v-else @logic="logicOpen = true" />
    </aside>
    <EditorLogicMap v-model:open="logicOpen" />
    <EditorVariablesModal v-model:open="variablesOpen" />
  </div>
</template>
