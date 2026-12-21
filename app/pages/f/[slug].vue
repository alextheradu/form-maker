<script setup lang="ts">
definePageMeta({ layout: "blank" });
const route = useRoute();
</script>

<template>
  <FormPage :slug="String(route.params.slug)" />
</template>
