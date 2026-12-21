<script setup lang="ts">
// Drag (or use the arrow buttons) to put options in order. The answer is every option id, in order.
import type { FormField } from "#shared/forms/types";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const order = computed<string[]>(() => {
  const ids = (props.field.options ?? []).map((o) => o.id);
  const v = Array.isArray(props.modelValue) ? (props.modelValue as string[]).filter((x) => ids.includes(x)) : [];
  return v.length === ids.length ? v : ids;
});
const touched = computed(() => Array.isArray(props.modelValue) && props.modelValue.length > 0);
const label = (id: string) => props.field.options?.find((o) => o.id === id)?.label ?? id;
function move(from: number, to: number) {
  if (props.disabled || to < 0 || to >= order.value.length) return;
  const next = [...order.value];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  emit("update:modelValue", next);
}
const dragging = ref<number | null>(null);
function onDrop(i: number) {
  if (dragging.value !== null && dragging.value !== i) move(dragging.value, i);
  dragging.value = null;
}
</script>

<template>
  <div :id="inputId" class="fw-rank" role="list">
    <div
      v-for="(id, i) in order"
      :key="id"
      class="fw-rank-item"
      :class="{ dragging: dragging === i }"
      role="listitem"
      :draggable="!disabled"
      @dragstart="dragging = i"
      @dragend="dragging = null"
      @dragover.prevent
      @drop.prevent="onDrop(i)"
    >
      <span class="fw-rank-num">{{ i + 1 }}</span>
      <span class="grow" style="flex: 1">{{ label(id) }}</span>
      <span class="fw-rank-btns">
        <button type="button" :disabled="disabled || i === 0" :aria-label="`Move ${label(id)} up`" @click="move(i, i - 1)">↑</button>
        <button type="button" :disabled="disabled || i === order.length - 1" :aria-label="`Move ${label(id)} down`" @click="move(i, i + 1)">↓</button>
      </span>
    </div>
    <button v-if="!touched && !disabled" type="button" class="fw-link-btn" style="align-self: flex-start; font-size: 0.85em" @click="emit('update:modelValue', order)">Keep this order</button>
  </div>
</template>
