<script setup lang="ts">
// Horizontal bars with the count and share written beside each one.
const props = defineProps<{ bars: { label: string; n: number }[]; of: number; unit?: "count" | "score" }>();
const top = computed(() => Math.max(1, ...props.bars.map((b) => b.n)));
</script>

<template>
  <ul class="grid gap-2.5">
    <li v-for="b in bars" :key="b.label" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
      <span class="truncate" :title="b.label">{{ b.label }}</span>
      <span class="tabular-nums text-muted">{{ unit === "score" ? b.n : `${b.n} (${of ? Math.round((b.n / of) * 100) : 0}%)` }}</span>
      <span class="col-span-2 h-2 overflow-hidden rounded-r bg-elevated"><i class="block h-full rounded-r bg-primary" :style="{ width: `${(b.n / top) * 100}%` }" /></span>
    </li>
  </ul>
</template>
