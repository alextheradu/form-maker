<script setup lang="ts">
import type { NuxtError } from "#app";

const props = defineProps<{ error: NuxtError }>();
const missing = computed(() => props.error.status === 404);
</script>

<template>
  <UApp>
    <main class="min-h-dvh grid place-items-center p-6">
      <div class="text-center max-w-sm">
        <p class="text-sm font-medium text-primary">{{ error.status }}</p>
        <h1 class="mt-2 text-2xl font-semibold text-highlighted">{{ missing ? "Page not found" : "Something went wrong" }}</h1>
        <p class="mt-2 text-muted">{{ missing ? "This page doesn't exist, or you don't have access to it." : error.statusText || error.message }}</p>
        <UButton class="mt-6" label="Go to your forms" @click="clearError({ redirect: '/dashboard' })" />
      </div>
    </main>
  </UApp>
</template>
