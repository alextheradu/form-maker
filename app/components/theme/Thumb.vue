<script setup lang="ts">
// A small drawing of a theme: its background, card, type and button.
import type { Theme } from "#shared/theme/schema";
import { backgroundLayers, themeVars } from "#shared/theme/css";

const props = defineProps<{ theme: Theme }>();
const bg = computed(() => backgroundLayers(props.theme));
const vars = computed(() => themeVars(props.theme));
const card = computed(() => ["classic", "chat"].includes(props.theme.layout.mode));
</script>

<template>
  <div class="relative isolate h-full w-full overflow-hidden" :style="vars" aria-hidden="true">
    <div class="absolute inset-0 -z-10" :class="bg.animatedClass" :style="bg.base">
      <div v-if="bg.image" class="absolute inset-0" :style="bg.image" />
      <div v-if="bg.overlay" class="absolute inset-0" :style="bg.overlay" />
    </div>
    <div v-if="theme.layout.mode === 'split'" class="absolute inset-y-0 left-0 w-2/5" :style="{ background: 'var(--fw-primary)' }" />
    <div class="absolute inset-0 grid place-items-center p-3" :class="theme.layout.mode === 'split' && 'pl-[46%]'">
      <div class="grid w-full max-w-32 gap-1.5" :class="card && 'p-2.5'" :style="card ? { background: 'var(--fw-card)', border: 'var(--fw-border-width) solid var(--fw-card-border)', borderRadius: 'min(var(--fw-card-radius), 10px)' } : {}">
        <span class="truncate text-[11px] leading-tight" :style="{ color: 'var(--fw-text)', fontFamily: 'var(--fw-heading-font)', fontWeight: 'var(--fw-heading-weight)' }">Aa</span>
        <span class="h-2.5" :style="{ background: 'var(--fw-input-bg)', border: '1px solid var(--fw-input-border)', borderRadius: 'min(var(--fw-input-radius), 4px)' }" />
        <span class="h-2.5 w-2/5" :style="{ background: 'var(--fw-primary)', borderRadius: 'min(var(--fw-button-radius), 6px)' }" />
      </div>
    </div>
  </div>
</template>
