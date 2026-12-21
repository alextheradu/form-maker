<script setup lang="ts">
// Put options in order by dragging or with the arrow buttons. The answer is every option id, in order.
import { VueDraggable } from "vue-draggable-plus";
import type { FormField } from "#shared/forms/types";
import { FIELD_EDIT } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const edit = inject(FIELD_EDIT, null);
const ids = computed(() => (props.field.options ?? []).map((o) => o.id));
const labelOf = (id: string) => props.field.options?.find((o) => o.id === id)?.label ?? "";
const ranked = computed(() => Array.isArray(props.modelValue) && props.modelValue.length > 0);
const order = computed({
  get: () => {
    const saved = Array.isArray(props.modelValue) ? (props.modelValue as string[]).filter((x) => ids.value.includes(x)) : [];
    return saved.length === ids.value.length ? saved : ids.value;
  },
  set: (v) => emit("update:modelValue", v),
});
function move(from: number, by: number) {
  const next = [...order.value];
  const [id] = next.splice(from, 1);
  next.splice(from + by, 0, id!);
  order.value = next;
}
</script>

<template>
  <div>
    <VueDraggable :id="inputId" v-model="order" tag="ol" class="fw-rank" :animation="150" :disabled="disabled || !!edit" ghost-class="fw-rank-ghost">
      <li v-for="(id, i) in order" :key="id" class="fw-choice fw-rank-item">
        <span class="fw-rank-num" :class="{ on: ranked }">{{ i + 1 }}</span>
        <InlineText v-if="edit" class="fw-choice-label" plain :model-value="labelOf(id)" placeholder="Option" :autofocus="edit.focusId.value === id" @update:model-value="edit.rename('options', id, $event)" @enter="edit.add('options', id)" @empty-backspace="edit.remove('options', id)" />
        <span v-else class="fw-choice-label">{{ labelOf(id) }}</span>
        <span v-if="!edit" class="fw-rank-btns">
          <button type="button" :disabled="disabled || i === 0" :aria-label="`Move ${labelOf(id)} up`" @click="move(i, -1)"><UIcon name="i-lucide-chevron-up" /></button>
          <button type="button" :disabled="disabled || i === order.length - 1" :aria-label="`Move ${labelOf(id)} down`" @click="move(i, 1)"><UIcon name="i-lucide-chevron-down" /></button>
        </span>
      </li>
    </VueDraggable>
    <button v-if="edit" type="button" class="fw-add-option" @click.stop="edit.add('options')"><UIcon name="i-lucide-plus" /> Add option</button>
    <button v-else-if="!ranked && !disabled" type="button" class="fw-link-btn fw-rank-keep" @click="order = [...order]">Use this order</button>
  </div>
</template>
