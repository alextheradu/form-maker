<script setup lang="ts">
const editor = useEditor();
const query = ref("");
const groups = computed(() => searchPalette(query.value));
function onDragStart(e: DragEvent, item: PaletteItem) {
  editor.dragging.value = { item, field: makeField(item) };
  e.dataTransfer!.effectAllowed = "copy";
  e.dataTransfer!.setData("text/plain", item.label);
}
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="p-3 pb-2"><UInput v-model="query" icon="i-lucide-search" size="sm" placeholder="Search fields" /></div>
    <div class="scroll-area flex-1 px-3 pb-6">
      <section v-for="g in groups" :key="g.label" class="mb-4">
        <h3 class="mb-1.5 text-xs text-muted">{{ g.label }}</h3>
        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-for="i in g.items"
            :key="i.key"
            type="button"
            draggable="true"
            class="flex min-w-0 items-center gap-2 rounded-md border border-default bg-default px-2 py-2 text-left text-xs leading-tight text-default hover:border-accented hover:bg-elevated/50 cursor-grab active:cursor-grabbing"
            @click="editor.addField(makeField(i))"
            @dragstart="onDragStart($event, i)"
            @dragend="editor.dragging.value = null"
          >
            <UIcon :name="i.icon" class="size-4 shrink-0 text-muted" />{{ i.label }}
          </button>
        </div>
      </section>
      <p v-if="!groups.length" class="py-8 text-center text-sm text-muted">Nothing matches "{{ query }}"</p>
    </div>
  </div>
</template>
