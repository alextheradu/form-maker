<script setup lang="ts">
// One field on the canvas: the real thing, with text you can edit in place and controls around it.
import type { FormField } from "#shared/forms/types";
import { FIELDS, isInput } from "#shared/forms/fields";
import { COLUMNS } from "#shared/forms/rows";
import { FIELD_EDIT } from "~/components/form/context";
import FieldBlock from "~/components/form/Field.vue";

const props = defineProps<{ field: FormField; inSection?: boolean }>();
const editor = useEditor();
const isSelected = computed(() => editor.selectedId.value === props.field.id);
const isDragged = computed(() => editor.dragging.value?.field.id === props.field.id);
const helpOpen = ref(false);
const editable = computed(() => isInput(props.field.type) || ["heading", "statement", "banner", "section"].includes(props.field.type));

provide(FIELD_EDIT, {
  rename: (list, id, label) => editor.renameOption(props.field.id, list, id, label),
  add: (list, after) => editor.addOption(props.field, list, after),
  remove: (list, id) => editor.removeOption(props.field, list, id),
  focusId: editor.focusOptionId,
});

const el = useTemplateRef("el");
function onDragStart(e: DragEvent) {
  editor.selectedId.value = props.field.id;
  editor.dragging.value = { field: props.field };
  e.dataTransfer!.effectAllowed = "move";
  e.dataTransfer!.setData("text/plain", props.field.label);
  e.dataTransfer!.setDragImage(el.value!, 0, 12);
}
const set = (patch: Partial<FormField>) => editor.patchField(props.field.id, patch);

const menu = computed(() => {
  const others = editor.def.value.pages.filter((p) => p.id !== editor.page.value?.id && p.kind !== "review");
  return [
    [
      { label: "Duplicate", icon: "i-lucide-copy", kbds: ["meta", "D"], onSelect: () => editor.duplicateField(props.field.id) },
      ...(editable.value && isInput(props.field.type) && !props.field.help ? [{ label: "Add caption", icon: "i-lucide-text", onSelect: () => (helpOpen.value = true) }] : []),
      ...(others.length ? [{ label: "Move to page", icon: "i-lucide-file-output", children: others.map((p) => ({ label: pageName(editor.def.value, p.id), onSelect: () => editor.moveToPage(props.field.id, p.id) })) }] : []),
    ],
    [{ label: "Delete", icon: "i-lucide-trash-2", color: "error" as const, kbds: ["delete"], onSelect: () => editor.deleteField(props.field.id) }],
  ];
});
</script>

<template>
  <div
    ref="el"
    class="canvas-block group/block"
    :class="{ 'is-selected': isSelected, 'is-dragged': isDragged, 'in-section': inSection }"
    :style="{ gridColumn: `span ${COLUMNS[field.width ?? 'full']}` }"
    :data-block="field.id"
    @click.stop="editor.selectedId.value = field.id"
  >
    <button type="button" class="canvas-grip" draggable="true" :aria-label="`Drag ${field.label}`" @dragstart="onDragStart" @dragend="editor.dragging.value = null"><UIcon name="i-lucide-grip-vertical" /></button>

    <div class="canvas-tools" @click.stop>
      <UTooltip v-if="isInput(field.type)" text="Required">
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-asterisk" :class="field.required ? 'text-error' : ''" :aria-pressed="!!field.required" aria-label="Required" @click="set({ required: !field.required })" />
      </UTooltip>
      <EditorReferenceMenu v-if="editable" @pick="set({ label: `${field.label} ${$event}`.trim() })">
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-braces" aria-label="Insert an earlier answer" />
      </EditorReferenceMenu>
      <UTooltip text="Delete"><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-trash-2" aria-label="Delete" @click="editor.deleteField(field.id)" /></UTooltip>
      <UDropdownMenu :items="menu" :content="{ align: 'end' }"><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="More" /></UDropdownMenu>
    </div>

    <span v-if="field.showIf?.conditions.length" class="canvas-flag"><UIcon name="i-lucide-split" />Conditional</span>

    <FieldBlock :field="{ ...field, width: undefined }" :model-value="undefined" :pipe="(t) => t ?? ''">
      <template v-if="editable" #label>
        <InlineText :model-value="field.label" :multiline="field.type === 'statement' || field.type === 'banner'" :placeholder="isInput(field.type) ? 'Question' : FIELDS[field.type].label" @update:model-value="set({ label: $event })" @focus="editor.selectedId.value = field.id" />
      </template>
      <template #help>
        <InlineText v-if="field.help || helpOpen" class="fw-help" multiline :model-value="field.help" placeholder="Caption" :autofocus="helpOpen" @update:model-value="set({ help: $event })" @focus="editor.selectedId.value = field.id" @blur="helpOpen = false" />
      </template>
      <template #empty>
        <div class="canvas-empty"><UIcon :name="FIELDS[field.type].icon" />{{ FIELDS[field.type].label }}<small>Set it up in the panel on the right</small></div>
      </template>
    </FieldBlock>
  </div>
</template>
