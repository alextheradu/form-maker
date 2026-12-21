<script setup lang="ts">
// The plus that shows up between two rows. Takes up no space in the grid.
defineEmits<{ pick: [item: PaletteItem] }>();
const open = ref(false);
</script>

<template>
  <div class="canvas-insert" :class="{ open }" @click.stop>
    <EditorAddMenu v-model:open="open" @pick="$emit('pick', $event)">
      <button type="button" aria-label="Add a field here"><UIcon name="i-lucide-plus" /></button>
    </EditorAddMenu>
  </div>
</template>
