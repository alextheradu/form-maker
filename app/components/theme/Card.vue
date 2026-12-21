<script setup lang="ts">
import type { Theme } from "#shared/theme/schema";

defineProps<{ theme: Theme; name: string }>();
</script>

<template>
  <button type="button" class="grid w-full gap-1.5 text-left cursor-pointer">
    <span class="block h-24 overflow-hidden rounded-md border border-default transition hover:border-accented"><ThemeThumb :theme="theme" /></span>
    <span class="truncate text-xs text-default">{{ name }}</span>
  </button>
</template>
