<script setup lang="ts">
// Blocks that show something and take no answer.
import type { FormField } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";

const props = defineProps<{ field: FormField; pipe: (text: string | undefined) => string }>();
const f = computed(() => props.field);
const html = computed(() => renderMarkdown(props.pipe(f.value.label)));
const caption = computed(() => (f.value.hideLabel ? "" : props.pipe(f.value.label)));

const TONES = { info: "i-lucide-info", success: "i-lucide-circle-check", warning: "i-lucide-triangle-alert", error: "i-lucide-circle-alert" } as const;

const video = computed(() => {
  const src = f.value.src;
  if (!src) return null;
  const embeds: [RegExp, string][] = [
    [/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/, "https://www.youtube-nocookie.com/embed/"],
    [/vimeo\.com\/(?:video\/)?(\d+)/, "https://player.vimeo.com/video/"],
    [/loom\.com\/share\/(\w+)/, "https://www.loom.com/embed/"],
  ];
  for (const [pattern, base] of embeds) {
    const id = pattern.exec(src)?.[1];
    if (id) return { embed: true, url: base + id };
  }
  return { embed: false, url: src };
});
</script>

<template>
  <div class="fw-field" :class="[`fw-block-${f.type}`, f.width && `fw-w-${f.width}`, f.align && `fw-text-${f.align}`]">
    <h2 v-if="f.type === 'heading'" class="fw-heading" :class="`size-${f.size ?? 'lg'}`">
      <slot name="label"><span class="fw-md" v-html="html" /></slot>
    </h2>
    <div v-else-if="f.type === 'statement'" class="fw-statement" :class="`size-${f.size ?? 'md'}`">
      <slot name="label"><div class="fw-md" v-html="html" /></slot>
    </div>
    <div v-else-if="f.type === 'banner'" class="fw-callout" :class="`tone-${f.tone ?? 'info'}`" role="note">
      <UIcon :name="TONES[f.tone ?? 'info']" />
      <div class="fw-callout-body"><slot name="label"><div class="fw-md" v-html="html" /></slot></div>
    </div>
    <hr v-else-if="f.type === 'divider'" class="fw-divider" />
    <div v-else-if="f.type === 'section'" class="fw-section-head">
      <slot name="label"><span class="fw-md" v-html="html" /></slot>
      <UIcon name="i-lucide-chevron-down" />
    </div>
    <figure v-else-if="f.type === 'image_block'" class="fw-image-block">
      <img v-if="f.src" :src="f.src" :alt="f.alt ?? ''" loading="lazy" />
      <slot v-else name="empty" />
      <figcaption v-if="caption">{{ caption }}</figcaption>
    </figure>
    <template v-else>
      <div v-if="caption" class="fw-label fw-label-wrap">{{ caption }}</div>
      <div v-if="f.type === 'video' && video" class="fw-video">
        <iframe v-if="video.embed" :src="video.url" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" :title="f.label" />
        <video v-else :src="video.url" controls playsinline />
      </div>
      <iframe v-else-if="f.type === 'pdf' && f.src" class="fw-frame" :src="f.src" :style="{ height: `${f.height ?? 520}px` }" :title="f.label" loading="lazy" />
      <!-- No allow-same-origin: this markup can't touch the form, its answers or anyone's session. -->
      <iframe v-else-if="f.type === 'html' && f.html" class="fw-frame" sandbox="allow-scripts allow-popups allow-forms" :srcdoc="f.html" :style="{ height: `${f.height ?? 240}px` }" :title="f.label" />
      <slot v-else name="empty" />
    </template>
  </div>
</template>
