<script setup lang="ts">
// Horizontal bars with the count and share written on each (one series, one color).
const props = withDefaults(defineProps<{ bars: { label: string; n: number }[]; total?: number; format?: (n: number) => string; percent?: boolean }>(), { percent: true });
const max = computed(() => Math.max(1, ...props.bars.map((b) => b.n)));
const denom = computed(() => props.total ?? props.bars.reduce((a, b) => a + b.n, 0));
const pct = (n: number) => (denom.value ? Math.round((n / denom.value) * 100) : 0);
</script>

<template>
  <div class="hbars">
    <div v-for="(b, i) in bars" :key="i" class="hbar">
      <span class="hbar-label" :title="b.label">{{ b.label }}</span>
      <span class="hbar-track">
        <span class="hbar-fill" :style="{ width: `${(b.n / max) * 100}%` }" />
      </span>
      <span class="hbar-value">
        <strong>{{ format ? format(b.n) : b.n }}</strong>
        <span v-if="percent" class="muted hbar-pct">{{ pct(b.n) }}%</span>
      </span>
    </div>
  </div>
</template>

<style>
.hbars {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hbar {
  display: grid;
  grid-template-columns: minmax(80px, 34%) 1fr 72px;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.hbar-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-2);
}
.hbar-track {
  height: 18px;
  background: var(--surface-2);
  border-radius: 4px;
  overflow: hidden;
}
.hbar-fill {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: 4px;
  min-width: 2px;
  transition: width 0.4s ease;
}
.hbar-pct {
  margin-left: 5px;
}
.hbar-value {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
