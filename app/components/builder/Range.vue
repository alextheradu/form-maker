<script setup lang="ts">
const model = defineModel<number>({ required: true });
withDefaults(defineProps<{ label: string; min: number; max: number; step?: number; unit?: string }>(), { step: 1, unit: "" });
</script>

<template>
  <label class="brange">
    <span class="brange-top"><span>{{ label }}</span><span class="mono muted">{{ Math.round(model * 100) / 100 }}{{ unit }}</span></span>
    <input v-model.number="model" type="range" :min="min" :max="max" :step="step" />
  </label>
</template>
