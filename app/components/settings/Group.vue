<script setup lang="ts">
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <section class="mb-6 rounded-lg border border-default bg-default">
    <header class="border-b border-default px-5 py-3.5">
      <h2 class="text-sm font-medium text-highlighted">{{ title }}</h2>
      <p v-if="description" class="mt-0.5 text-xs text-muted">{{ description }}</p>
    </header>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 p-5"><slot /></div>
  </section>
</template>
