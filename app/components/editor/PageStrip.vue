<script setup lang="ts">
// Every screen of the form along the bottom of the editor. Drop a field on a page to move it there.
import { VueDraggable } from "vue-draggable-plus";
import { newField } from "#shared/forms/fields";
import type { FormPage } from "#shared/forms/types";

const editor = useEditor();
const { def, screen } = editor;
defineEmits<{ logic: []; variables: [] }>();
const pages = computed({ get: () => def.value.pages, set: (v: FormPage[]) => (def.value.pages = v) });
const isOn = (kind: string, id?: string) => screen.value.kind === kind && (!id || (screen.value as { id?: string }).id === id);
const chip = (on: boolean) => ["group/chip flex h-8 shrink-0 items-center gap-1.5 rounded-md border pl-2.5 pr-1 text-xs font-medium cursor-pointer select-none", on ? "border-primary bg-primary/5 text-primary" : "border-default bg-default text-default hover:bg-elevated/60"];
const over = ref<string | null>(null);

function dropOn(p: FormPage) {
  const dragged = editor.dragging.value;
  over.value = null;
  if (!dragged || p.kind === "review") return;
  if ("item" in dragged) {
    editor.show({ kind: "page", id: p.id });
    editor.addField(dragged.field);
  } else editor.moveToPage(dragged.field.id, p.id);
  editor.dragging.value = null;
}
const pageMenu = (p: FormPage) => [
  [{ label: "Duplicate", icon: "i-lucide-copy", onSelect: () => editor.duplicatePage(p.id) }],
  [{ label: "Delete", icon: "i-lucide-trash-2", color: "error" as const, disabled: def.value.pages.length <= 1, onSelect: () => editor.deletePage(p.id) }],
];
const endingMenu = (id: string) => [
  [{ label: "Duplicate", icon: "i-lucide-copy", onSelect: () => editor.duplicateEnding(id) }],
  [{ label: "Delete", icon: "i-lucide-trash-2", color: "error" as const, onSelect: () => editor.deleteEnding(id) }],
];
const addMenu = computed(() => [
  [
    { label: "Form page", description: "Ask questions", icon: "i-lucide-file-text", onSelect: () => editor.addPage() },
    { label: "Scheduling", description: "Let people book a time", icon: "i-lucide-calendar-check", onSelect: () => editor.addPage("form", { title: "Book a time", fields: [newField("schedule")] }) },
    { label: "Payment", description: "Take a card payment", icon: "i-lucide-credit-card", onSelect: () => editor.addPage("form", { title: "Payment", fields: [newField("payment")] }) },
    { label: "Cover", description: "Introduce the form", icon: "i-lucide-panel-top", disabled: def.value.welcome?.enabled, onSelect: () => editor.toggleCover(true) },
    { label: "Review", description: "Check answers before submitting", icon: "i-lucide-list-checks", onSelect: () => editor.addPage("review") },
    { label: "Ending", description: "Say thanks or redirect", icon: "i-lucide-flag", onSelect: () => editor.addEnding() },
  ],
]);
</script>

<template>
  <footer class="flex h-12 items-center gap-2 border-t border-default bg-default px-3">
    <div class="flex min-w-0 items-center gap-1.5 overflow-x-auto py-2 [scrollbar-width:none]">
      <div v-if="def.welcome?.enabled" role="button" tabindex="0" :class="chip(isOn('cover'))" @click="editor.show({ kind: 'cover' })" @keydown.enter="editor.show({ kind: 'cover' })">
        <UIcon name="i-lucide-panel-top" class="size-3.5" /><span class="pr-1.5">Cover</span>
      </div>
      <VueDraggable v-model="pages" :animation="150" class="flex items-center gap-1.5" filter="[data-menu]" :prevent-on-filter="false">
        <div
          v-for="p in pages"
          :key="p.id"
          role="button"
          tabindex="0"
          :class="[chip(isOn('page', p.id)), over === p.id && 'ring-2 ring-primary']"
          @click="editor.show({ kind: 'page', id: p.id })"
          @keydown.enter="editor.show({ kind: 'page', id: p.id })"
          @dragover="editor.dragging.value && ($event.preventDefault(), (over = p.id))"
          @dragleave="over = null"
          @drop.prevent="dropOn(p)"
        >
          <UIcon :name="p.kind === 'review' ? 'i-lucide-list-checks' : 'i-lucide-file-text'" class="size-3.5" />
          <span class="max-w-36 truncate">{{ pageName(def, p.id) }}</span>
          <UDropdownMenu :items="pageMenu(p)" :content="{ side: 'top' }"><UButton data-menu size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="`${pageName(def, p.id)} options`" class="opacity-0 group-hover/chip:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100" @click.stop /></UDropdownMenu>
        </div>
      </VueDraggable>
      <div v-for="e in def.endings ?? []" :key="e.id" role="button" tabindex="0" :class="chip(isOn('ending', e.id))" @click="editor.show({ kind: 'ending', id: e.id })" @keydown.enter="editor.show({ kind: 'ending', id: e.id })">
        <UIcon name="i-lucide-flag" class="size-3.5" /><span class="max-w-36 truncate">{{ plain(e.title) }}</span>
        <UDropdownMenu :items="endingMenu(e.id)" :content="{ side: 'top' }"><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="`${e.title} options`" class="opacity-0 group-hover/chip:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100" @click.stop /></UDropdownMenu>
      </div>
    </div>
    <UDropdownMenu :items="addMenu" :content="{ side: 'top', align: 'start' }" :ui="{ content: 'w-64' }"><UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-plus" label="Add page" class="shrink-0" /></UDropdownMenu>
    <span class="flex-1" />
    <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-square-function" label="Calculations" @click="$emit('variables')" />
    <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-workflow" label="Logic" @click="$emit('logic')" />
  </footer>
</template>
