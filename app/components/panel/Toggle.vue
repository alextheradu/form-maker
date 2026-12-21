<script setup lang="ts">
defineProps<{ label: string; description?: string; disabled?: boolean }>();
const model = defineModel<boolean | undefined>();
const id = useId();
</script>

<template>
  <div class="flex items-start justify-between gap-4">
    <label :for="id" class="min-w-0 cursor-pointer">
      <span class="block text-sm text-default">{{ label }}</span>
      <span v-if="description" class="mt-0.5 block text-xs text-muted">{{ description }}</span>
    </label>
    <USwitch :id="id" :model-value="!!model" :disabled="disabled" size="sm" class="mt-0.5" @update:model-value="model = $event" />
  </div>
</template>
