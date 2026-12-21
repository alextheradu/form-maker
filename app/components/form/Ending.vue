<script setup lang="ts">
import { toIcs, type Slot } from "#shared/forms/schedule";

export type Booking = Slot & { title: string; location: string | null };
defineProps<{
  ending: { title: string; html: string; image: string | null; buttonLabel: string | null; buttonUrl: string | null; score: { score: number; max: number } | null; pdf?: boolean; bookings?: Booking[] };
  /** The split layout already shows the image beside the text. */
  hideImage?: boolean;
}>();
defineEmits<{ pdf: [] }>();
function addToCalendar(b: Booking) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toIcs({ ...b, location: b.location ?? undefined, uid: `${b.start}@formwork` })], { type: "text/calendar" }));
  a.download = "invite.ics";
  a.click();
  URL.revokeObjectURL(a.href);
}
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
      <button v-for="b in ending.bookings" :key="b.start" type="button" class="fw-btn fw-btn-secondary" @click="addToCalendar(b)"><UIcon name="i-lucide-calendar-plus" />Add to calendar</button>
      <button v-if="ending.pdf" type="button" class="fw-btn fw-btn-secondary" @click="$emit('pdf')"><UIcon name="i-lucide-download" />Download PDF</button>
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>
