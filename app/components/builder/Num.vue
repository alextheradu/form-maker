<script setup lang="ts">
// A number input whose model is undefined when empty.
const model = defineModel<number | undefined>();
defineProps<{ label?: string; min?: number; max?: number; step?: number; placeholder?: string }>();
function set(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  model.value = v === "" || !Number.isFinite(Number(v)) ? undefined : Number(v);
}
</script>

<template>
  <div class="field">
    <label v-if="label">{{ label }}</label>
    <input class="input input-sm" type="number" :value="model ?? ''" :min="min" :max="max" :step="step ?? 'any'" :placeholder="placeholder" @input="set" />
  </div>
</template>
