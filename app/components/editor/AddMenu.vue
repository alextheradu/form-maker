<script setup lang="ts">
// Searchable list of everything that can be added, opened from a plus button or Ctrl+B.
const emit = defineEmits<{ pick: [item: PaletteItem] }>();
const open = defineModel<boolean>("open", { default: false });
const query = ref("");
const groups = computed(() => searchPalette(query.value));
watch(open, (v) => v && (query.value = ""));
function pick(item: PaletteItem | undefined) {
  if (!item) return;
  open.value = false;
  emit("pick", item);
}
</script>

<template>
  <UPopover v-model:open="open" :content="{ side: 'bottom', align: 'center', collisionPadding: 12 }" :ui="{ content: 'w-72' }">
    <slot />
    <template #content>
      <div class="border-b border-default p-2">
        <UInput v-model="query" autofocus icon="i-lucide-search" size="sm" placeholder="Search fields" @keydown.enter.prevent="pick(groups[0]?.items[0])" />
      </div>
      <div class="scroll-area max-h-80 p-1.5">
        <div v-for="g in groups" :key="g.label" class="mb-2 last:mb-0">
          <p class="px-2 py-1 text-xs text-muted">{{ g.label }}</p>
          <button v-for="i in g.items" :key="i.key" type="button" class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-elevated focus-visible:bg-elevated outline-none cursor-pointer" @click="pick(i)">
            <UIcon :name="i.icon" class="size-4 text-muted" />{{ i.label }}
          </button>
        </div>
        <p v-if="!groups.length" class="px-2 py-6 text-center text-sm text-muted">Nothing matches "{{ query }}"</p>
      </div>
    </template>
  </UPopover>
</template>
