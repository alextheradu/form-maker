<script setup lang="ts">
const { meta } = useMeta();
</script>

<template>
  <span class="inline-flex items-center gap-2 font-semibold text-highlighted text-[15px] tracking-tight">
    <svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><rect width="24" height="24" rx="6" class="fill-(--ui-bg-inverted)" /><path d="M7 6.5h10M7 12h6.5M7 17.5h3" stroke="#fff" stroke-width="2.4" stroke-linecap="round" /></svg>
    {{ meta?.appName ?? "Formwork" }}
  </span>
</template>
