<script setup lang="ts">
// The form's title and description. On a title band, a logo in the card sits beside them.
import { headerOf } from "#shared/theme/css";
import { THEME } from "./context";

const theme = inject(THEME, null);
const logo = computed(() => (theme && headerOf(theme.value).style === "band" && theme.value.branding.logoPosition === "card" ? theme.value.branding.logo : ""));
</script>

<template>
  <header class="fw-header">
    <img v-if="logo" class="fw-logo" :src="logo" alt="" />
    <div class="fw-header-text"><slot /></div>
  </header>
</template>
