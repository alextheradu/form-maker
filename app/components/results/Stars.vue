<script setup lang="ts">
// Reviewer rating, in half stars.
defineProps<{ label: string; readonly?: boolean; size?: "sm" | "md" | "lg" }>();
const model = defineModel<number | null | undefined>();
</script>

<template><UInputRating :model-value="model ?? 0" :step="0.5" clearable color="primary" :size="size ?? 'md'" :readonly="readonly" :aria-label="label" @update:model-value="model = $event ?? 0" /></template>
