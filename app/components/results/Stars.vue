<script setup lang="ts">
// Reviewer rating, in half stars. One plain element that works out the score from where it's
// clicked, so it behaves the same in every browser and on touch screens.
const props = defineProps<{ label: string; readonly?: boolean }>();
const model = defineModel<number | null | undefined>();
const value = computed(() => model.value ?? 0);
const hovered = ref<number | null>(null);
const shown = computed(() => hovered.value ?? value.value);

function at(e: MouseEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return Math.min(5, Math.max(0.5, Math.ceil(((e.clientX - box.left) / box.width) * 10) / 2));
}
const STEP: Record<string, number> = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 };
function onKey(e: KeyboardEvent) {
  const next = e.key in STEP ? value.value + STEP[e.key]! : /^[1-5]$/.test(e.key) ? Number(e.key) : e.key === "Backspace" || e.key === "Delete" ? 0 : null;
  if (next === null) return;
  e.preventDefault();
  model.value = Math.min(5, Math.max(0, next));
}
const STAR = "M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.45 6.2 20.5l1.1-6.47L2.6 9.45l6.5-.95z";
</script>

<template>
  <div class="inline-flex items-center gap-2">
    <div
      class="stars"
      :role="readonly ? 'img' : 'slider'"
      :tabindex="readonly ? undefined : 0"
      :aria-label="readonly ? `${label}: ${value || 'not scored'}` : label"
      :aria-valuemin="readonly ? undefined : 0"
      :aria-valuemax="readonly ? undefined : 5"
      :aria-valuenow="readonly ? undefined : value"
      :aria-valuetext="readonly ? undefined : value ? `${value} of 5` : 'Not scored'"
      :data-readonly="readonly || undefined"
      @click="!props.readonly && (model = at($event))"
      @mousemove="!props.readonly && (hovered = at($event))"
      @mouseleave="hovered = null"
      @keydown="!props.readonly && onKey($event)"
    >
      <svg v-for="n in 5" :key="n" viewBox="0 0 24 24" aria-hidden="true">
        <path :d="STAR" class="empty" />
        <path v-if="shown >= n - 0.5" :d="STAR" class="full" :style="shown < n ? { clipPath: 'inset(0 50% 0 0)' } : undefined" />
      </svg>
    </div>
    <template v-if="value || hovered">
      <span class="w-6 text-sm tabular-nums" :class="hovered === null ? 'text-highlighted' : 'text-muted'">{{ shown }}</span>
      <button v-if="value && !readonly" type="button" class="text-xs text-muted hover:text-default hover:underline cursor-pointer" @click="model = 0">Clear</button>
    </template>
  </div>
</template>

<style>
.stars {
  display: inline-flex;
  border-radius: 4px;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-user-select: none;
  user-select: none;
}
.stars[data-readonly] {
  cursor: default;
}
.stars:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.stars svg {
  width: 26px;
  height: 26px;
  padding: 1.5px;
  pointer-events: none;
}
.stars path {
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.stars .empty {
  fill: none;
  stroke: var(--ui-border-accented);
}
.stars:not([data-readonly]) .empty {
  stroke: var(--ui-text-dimmed);
}
.stars .full {
  fill: var(--ui-primary);
  stroke: var(--ui-primary);
  /* Clips measure from the drawing, not the star, so halves are even. */
  transform-box: view-box;
}
.stars .full[style] {
  clip-path: inset(0 50% 0 0);
}
</style>
