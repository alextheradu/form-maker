<script setup lang="ts">
// 0.5 to 5 in half steps (from cont.d). Left half of a star is the half point, right half the whole.
// Hover previews; clicking the current value clears it. Arrow keys move by half a star.
const props = withDefaults(defineProps<{ modelValue: number | null; readonly?: boolean; size?: number }>(), { size: 22 });
const emit = defineEmits<{ "update:modelValue": [number] }>();
const hover = ref<number | null>(null);
const shown = computed(() => hover.value ?? props.modelValue ?? 0);
function valueAt(e: MouseEvent, i: number) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return e.clientX - r.left < r.width / 2 ? i - 0.5 : i;
}
function set(v: number) {
  if (props.readonly) return;
  emit("update:modelValue", v === props.modelValue ? 0 : v);
}
function key(e: KeyboardEvent) {
  if (props.readonly) return;
  const cur = props.modelValue ?? 0;
  if (e.key === "ArrowRight" || e.key === "ArrowUp") emit("update:modelValue", Math.min(5, cur + 0.5));
  else if (e.key === "ArrowLeft" || e.key === "ArrowDown") emit("update:modelValue", Math.max(0, cur - 0.5));
  else return;
  e.preventDefault();
}
</script>

<template>
  <div class="ui-stars" :class="{ readonly }" role="slider" :aria-valuenow="modelValue ?? 0" aria-valuemin="0" aria-valuemax="5" :tabindex="readonly ? -1 : 0" @keydown="key" @mouseleave="hover = null">
    <span
      v-for="i in 5"
      :key="i"
      class="ui-star"
      :style="{ width: `${size}px`, height: `${size}px`, '--fill': `${Math.max(0, Math.min(1, shown - (i - 1))) * 100}%` }"
      @mousemove="!readonly && (hover = valueAt($event, i))"
      @click="set(valueAt($event, i))"
    />
  </div>
</template>

<style>
.ui-stars {
  display: inline-flex;
  gap: 2px;
  cursor: pointer;
  border-radius: 6px;
}
.ui-stars.readonly {
  cursor: default;
}
.ui-star {
  display: inline-block;
  background: linear-gradient(90deg, #f5a623 var(--fill), #d9d9e0 var(--fill));
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2l2.95 6.6 7.05.7-5.3 4.75 1.55 7.05L12 17.5l-6.25 3.6 1.55-7.05L2 9.3l7.05-.7z'/%3E%3C/svg%3E") center/contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2l2.95 6.6 7.05.7-5.3 4.75 1.55 7.05L12 17.5l-6.25 3.6 1.55-7.05L2 9.3l7.05-.7z'/%3E%3C/svg%3E") center/contain no-repeat;
}
</style>
