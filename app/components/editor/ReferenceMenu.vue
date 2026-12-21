<script setup lang="ts">
// Inserts a reference to an earlier answer, e.g. {{email}}.
const editor = useEditor();
const emit = defineEmits<{ pick: [token: string] }>();
const items = computed(() => {
  const groups = new Map<string, { label: string; onSelect: () => void }[]>();
  for (const t of pipeTokens(editor.def.value)) {
    const list = groups.get(t.group) ?? [];
    list.push({ label: t.label, onSelect: () => emit("pick", t.token) });
    groups.set(t.group, list);
  }
  return [...groups].map(([group, list]) => [{ label: group, type: "label" as const }, ...list]);
});
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }" :ui="{ content: 'max-h-80 w-60' }">
    <slot><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-braces" label="Insert answer" /></slot>
  </UDropdownMenu>
</template>
