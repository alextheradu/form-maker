<script setup lang="ts">
// Vertical bars over time or across a scale. Values sit on top of each bar; labels thin out when crowded.
const props = withDefaults(defineProps<{ bars: { label: string; n: number }[]; height?: number; dateLabels?: boolean }>(), { height: 140 });
const max = computed(() => Math.max(1, ...props.bars.map((b) => b.n)));
const every = computed(() => (props.bars.length > 16 ? Math.ceil(props.bars.length / 8) : 1));
const short = (l: string) => (props.dateLabels && /^\d{4}-\d{2}-\d{2}$/.test(l) ? new Date(`${l}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : l);
</script>

<template>
  <div class="cols" :style="{ '--h': `${height}px` }">
    <div v-for="(b, i) in bars" :key="i" class="col" :title="`${short(b.label)}: ${b.n}`">
      <span class="col-value" :class="{ hide: !b.n && bars.length > 12 }">{{ b.n }}</span>
      <span class="col-bar" :style="{ height: `${Math.round((b.n / max) * (height - 16))}px` }" :data-zero="!b.n || undefined" />
      <span class="col-label">{{ i % every === 0 ? short(b.label) : "" }}</span>
    </div>
  </div>
</template>

<style>
.cols {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: calc(var(--h) + 36px);
  padding-top: 4px;
}
.col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
}
.col-value {
  font-size: 10px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  margin-bottom: 2px;
}
.col-value.hide {
  visibility: hidden;
}
.col-bar {
  width: 100%;
  max-width: 36px;
  background: var(--accent);
  border-radius: 3px 3px 0 0;
  min-height: 2px;
  transition: height 0.4s ease;
}
.col-bar[data-zero] {
  background: var(--surface-3);
}
.col-label {
  font-size: 10px;
  color: var(--muted);
  height: 16px;
  margin-top: 4px;
  white-space: nowrap;
}
</style>
