<script setup lang="ts">
// Framed on other sites by /embed.js (or a plain iframe). Reports its height to the parent.
definePageMeta({ layout: "blank" });
const route = useRoute();
</script>

<template>
  <FormPage :slug="String(route.params.slug)" :embedded="true" />
</template>
