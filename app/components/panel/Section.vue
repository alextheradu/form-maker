<script setup lang="ts">
const props = defineProps<{ title: string; collapsed?: boolean; hint?: string }>();
const open = ref(!props.collapsed);
</script>

<template>
  <UCollapsible v-model:open="open" :unmount-on-hide="true" class="border-b border-default last:border-0">
    <button type="button" class="group flex w-full items-center justify-between px-4 py-3 text-[13px] font-medium text-highlighted cursor-pointer">
      <span>{{ title }}<span v-if="hint" class="ml-2 font-normal text-muted">{{ hint }}</span></span>
      <UIcon name="i-lucide-chevron-down" class="size-4 text-dimmed transition-transform group-data-[state=closed]:-rotate-90" />
    </button>
    <template #content>
      <div class="grid gap-3.5 px-4 pb-4"><slot /></div>
    </template>
  </UCollapsible>
</template>
