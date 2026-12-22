<script setup lang="ts">
// The bar starts slightly filled: an empty one looks like a stray line.
defineProps<{ kind: "bar" | "steps" | "fraction" | "dots" | "none"; now: number; total: number }>();
</script>

<template>
  <div class="fw-progress" role="progressbar" :aria-valuenow="now" aria-valuemin="0" :aria-valuemax="total" :aria-valuetext="`Step ${now + 1} of ${total}`">
    <div v-if="kind === 'steps' || kind === 'dots'" :class="`fw-${kind}`"><span v-for="i in total" :key="i" :class="{ on: i - 1 <= now }" /></div>
    <span v-else-if="kind === 'fraction'">{{ now + 1 }} / {{ total }}</span>
    <div v-else class="fw-progress-track"><div class="fw-progress-fill" :style="{ width: `${Math.max(4, (now / total) * 100)}%` }" /></div>
  </div>
</template>
