<script setup lang="ts">
const model = defineModel<boolean>({ default: false });
defineProps<{ label?: string; hint?: string; disabled?: boolean }>();
</script>

<template>
  <label class="ui-switch-row" :class="{ disabled }">
    <span class="grow">
      <span v-if="label" class="ui-switch-label">{{ label }}</span>
      <span v-if="hint" class="field-hint" style="display: block">{{ hint }}</span>
      <slot />
    </span>
    <span class="switch">
      <input v-model="model" type="checkbox" :disabled="disabled" />
      <span />
    </span>
  </label>
</template>

<style>
.ui-switch-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  cursor: pointer;
}
.ui-switch-row.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.ui-switch-row .switch {
  margin-top: 1px;
}
.ui-switch-label {
  font-size: 13px;
  font-weight: 550;
}
</style>
