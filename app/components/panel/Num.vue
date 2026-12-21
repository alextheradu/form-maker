<script setup lang="ts">
const props = defineProps<{ min?: number; max?: number; step?: number; placeholder?: string; suffix?: string }>();
const model = defineModel<number | null | undefined>();
function set(raw: string | number | undefined) {
  if (raw === "" || raw === undefined) return void (model.value = undefined);
  const n = Number(raw);
  if (Number.isFinite(n)) model.value = Math.max(props.min ?? -Infinity, Math.min(props.max ?? Infinity, n));
}
</script>

<template>
  <UInput type="number" :model-value="model ?? undefined" :min="min" :max="max" :step="step ?? 'any'" :placeholder="placeholder" @change="set(($event.target as HTMLInputElement).value)">
    <template v-if="suffix" #trailing><span class="text-xs text-muted">{{ suffix }}</span></template>
  </UInput>
</template>
