<script setup lang="ts">
defineProps<{
  ending: { title: string; html: string; image: string | null; buttonLabel: string | null; buttonUrl: string | null; score: { score: number; max: number } | null };
  /** The split layout already shows the image beside the text. */
  hideImage?: boolean;
}>();
</script>

<template>
  <section class="fw-ending">
    <img v-if="ending.image && !hideImage" class="fw-ending-image" :src="ending.image" alt="" />
    <div v-else class="fw-ending-icon" aria-hidden="true"><UIcon name="i-lucide-check" /></div>
    <slot name="title"><h1 class="fw-ending-title">{{ ending.title }}</h1></slot>
    <slot name="body"><div v-if="ending.html" class="fw-ending-body fw-md" v-html="ending.html" /></slot>
    <p v-if="ending.score" class="fw-score"><b>{{ ending.score.score }}</b> / {{ ending.score.max }}</p>
    <div class="fw-ending-actions">
      <a v-if="ending.buttonUrl" class="fw-btn fw-btn-primary" :href="ending.buttonUrl" target="_blank" rel="noopener">{{ ending.buttonLabel || "Continue" }}</a>
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>
