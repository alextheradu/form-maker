<script setup lang="ts">
import { VueDraggable } from "vue-draggable-plus";
import type { FieldOption, FormField, TableColumnKind } from "#shared/forms/types";
import { opt } from "#shared/forms/fields";
import type { OptionList } from "~/components/form/context";

const props = defineProps<{ field: FormField; list: OptionList; images?: boolean; points?: boolean }>();
const editor = useEditor();
const items = computed({
  get: () => props.field[props.list] ?? [],
  set: (v) => editor.patchField(props.field.id, { [props.list]: v }),
});
const patch = (id: string, change: Partial<FieldOption>) => (items.value = items.value.map((o) => (o.id === id ? { ...o, ...change } : o)));
const KINDS: { label: string; value: TableColumnKind }[] = [
  { label: "Text", value: "text" },
  { label: "Number", value: "number" },
  { label: "Date", value: "date" },
  { label: "Dropdown", value: "select" },
  { label: "Checkbox", value: "checkbox" },
];

const bulkOpen = ref(false);
const bulk = ref("");
function openBulk() {
  bulk.value = items.value.map((o) => o.label).join("\n");
  bulkOpen.value = true;
}
function applyBulk() {
  // Same label, same id: answers already sent keep pointing at the right option.
  const left = [...items.value];
  items.value = bulk.value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((label) => {
      const i = left.findIndex((o) => o.label === label);
      return i === -1 ? { ...opt(label), ...(props.field.type === "table" ? { kind: "text" as const } : {}) } : left.splice(i, 1)[0]!;
    });
  bulkOpen.value = false;
}
</script>

<template>
  <div class="grid gap-2">
    <VueDraggable v-model="items" handle="[data-grip]" :animation="150" class="grid gap-1.5">
      <div v-for="o in items" :key="o.id" class="grid gap-1.5">
        <div class="flex items-center gap-1">
          <UIcon name="i-lucide-grip-vertical" data-grip class="size-4 shrink-0 cursor-grab text-dimmed" />
          <UInput size="sm" class="flex-1" :model-value="o.label" aria-label="Label" @update:model-value="patch(o.id, { label: String($event) })" />
          <UInput v-if="points" size="sm" type="number" class="w-16" :model-value="o.points" placeholder="Pts" aria-label="Points" @update:model-value="patch(o.id, { points: $event as unknown === '' ? undefined : Number($event) })" />
          <USelect v-if="field.type === 'table'" size="sm" class="w-28" :model-value="o.kind ?? 'text'" :items="KINDS" aria-label="Column type" @update:model-value="patch(o.id, { kind: $event })" />
          <UPopover v-if="images" :content="{ side: 'left' }" :ui="{ content: 'w-72 p-3' }">
            <UButton size="sm" color="neutral" variant="ghost" :aria-label="`Image for ${o.label}`" :icon="o.image ? undefined : 'i-lucide-image'" :avatar="o.image ? { src: o.image } : undefined" />
            <template #content><PanelMedia label="Image" :model-value="o.image" @update:model-value="patch(o.id, { image: $event })" /></template>
          </UPopover>
          <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="`Remove ${o.label}`" :disabled="items.length <= 1" @click="editor.removeOption(field, list, o.id)" />
        </div>
        <UInputTags v-if="o.kind === 'select'" size="sm" class="pl-5" :model-value="o.choices ?? []" placeholder="Type a choice, press Enter" @update:model-value="patch(o.id, { choices: $event as string[] })" />
      </div>
    </VueDraggable>
    <div class="flex gap-1">
      <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-plus" label="Add" @click="editor.addOption(field, list)" />
      <UButton size="sm" color="neutral" variant="ghost" label="Bulk edit" @click="openBulk" />
    </div>
    <UModal v-model:open="bulkOpen" title="Bulk edit" description="One per line." :ui="{ footer: 'justify-end' }">
      <template #body><UTextarea v-model="bulk" :rows="12" autofocus aria-label="Options" /></template>
      <template #footer>
        <UButton label="Cancel" color="neutral" variant="outline" @click="bulkOpen = false" />
        <UButton label="Save" @click="applyBulk" />
      </template>
    </UModal>
  </div>
</template>
