<script setup lang="ts">
// A button that opens a small menu. Closes on outside click, Escape, or picking an item.
const props = withDefaults(defineProps<{ align?: "left" | "right"; label?: string }>(), { align: "right", label: "More" });
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const onDoc = (e: MouseEvent) => {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false;
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === "Escape") open.value = false;
};
onMounted(() => {
  document.addEventListener("mousedown", onDoc);
  document.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener("mousedown", onDoc);
  document.removeEventListener("keydown", onKey);
});
</script>

<template>
  <div ref="root" style="position: relative; display: inline-flex">
    <slot name="trigger" :toggle="() => (open = !open)" :open="open">
      <button class="btn btn-ghost btn-sm btn-icon" :aria-label="props.label" :aria-expanded="open" @click.stop="open = !open">⋯</button>
    </slot>
    <div v-if="open" class="menu" :style="{ top: 'calc(100% + 4px)', [align]: 0 }" @click="open = false">
      <slot />
    </div>
  </div>
</template>
