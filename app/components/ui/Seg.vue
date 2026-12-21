<script setup lang="ts" generic="T extends string | number | boolean">
const model = defineModel<T>({ required: true });
defineProps<{ options: { value: T; label: string; title?: string }[] }>();
</script>

<template>
  <div class="seg" role="group">
    <button v-for="o in options" :key="String(o.value)" type="button" :title="o.title" :aria-pressed="model === o.value" @click="model = o.value">{{ o.label }}</button>
  </div>
</template>
