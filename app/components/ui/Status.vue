<script setup lang="ts">
const props = defineProps<{ value: string; label?: string }>();
const TONES: Record<string, [string, string]> = {
  draft: ["gray", "Partial"],
  submitted: ["blue", "New"],
  in_review: ["purple", "In review"],
  needs_info: ["yellow", "Needs info"],
  accepted: ["green", "Accepted"],
  rejected: ["red", "Rejected"],
  withdrawn: ["gray", "Withdrawn"],
  open: ["green", "Open"],
  closed: ["gray", "Closed"],
  upcoming: ["blue", "Scheduled"],
  full: ["orange", "Full"],
  archived: ["gray", "Archived"],
};
const tone = computed(() => TONES[props.value]?.[0] ?? "gray");
const text = computed(() => props.label ?? TONES[props.value]?.[1] ?? props.value);
</script>

<template>
  <span class="badge" :class="`tone-${tone}`"><span class="dot" />{{ text }}</span>
</template>
