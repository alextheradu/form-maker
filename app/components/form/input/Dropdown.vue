<script setup lang="ts">
// Dropdown and multiselect, with type-to-filter.
import { ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from "reka-ui";
import type { FormField } from "#shared/forms/types";
import { FIELD_EDIT, RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: [] }>();
const run = inject(RUN)!;
const edit = inject(FIELD_EDIT, null);
const multi = computed(() => props.field.type === "multi_select");
const labelOf = (id: unknown) => props.field.options?.find((o) => o.id === id)?.label ?? "";
const picks = computed<string[]>(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []));
const placeholder = computed(() => props.field.placeholder || run.labels.choose);

const model = computed({
  get: () => (multi.value ? picks.value : ((props.modelValue as string) ?? "")),
  set: (v) => {
    if (multi.value && props.field.max && (v as string[]).length > props.field.max) return;
    emit("update:modelValue", v);
    if (!multi.value) emit("picked");
  },
});

// The list renders inside the form's root so it keeps the theme, without being cut off by the card.
const host = ref<HTMLElement | null>(null);
const root = shallowRef<HTMLElement | null>(null);
onMounted(() => (root.value = host.value?.closest<HTMLElement>(".fw-root") ?? null));
</script>

<template>
  <div ref="host" class="fw-combo">
    <ComboboxRoot v-model="model" :multiple="multi" :disabled="disabled" open-on-click :reset-search-term-on-select="!multi">
      <ComboboxAnchor class="fw-input fw-combo-box" :data-invalid="invalid || undefined">
        <template v-if="multi">
          <span v-for="id in picks" :key="id" class="fw-tag">
            {{ labelOf(id) }}
            <button v-if="!disabled" type="button" :aria-label="`Remove ${labelOf(id)}`" @click.stop="model = picks.filter((x) => x !== id)"><UIcon name="i-lucide-x" /></button>
          </span>
        </template>
        <ComboboxInput :id="inputId" class="fw-combo-input" :display-value="(v) => (multi ? '' : labelOf(v))" :placeholder="multi && picks.length ? '' : placeholder" :aria-invalid="invalid" :aria-describedby="describedBy" autocomplete="off" />
        <button v-if="!multi && model && !field.required && !disabled" type="button" class="fw-combo-clear" aria-label="Clear" @click.stop="emit('update:modelValue', '')"><UIcon name="i-lucide-x" /></button>
        <ComboboxTrigger class="fw-combo-trigger" aria-label="Show options"><UIcon name="i-lucide-chevron-down" /></ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal v-if="root && !edit" :to="root">
        <ComboboxContent class="fw-popup" position="popper" :side-offset="4" :collision-padding="8">
          <ComboboxViewport class="fw-popup-list">
            <ComboboxEmpty class="fw-popup-empty">No matches</ComboboxEmpty>
            <ComboboxItem v-for="o in field.options" :key="o.id" :value="o.id" :text-value="o.label" class="fw-popup-item">
              <span>{{ o.label }}</span>
              <UIcon v-if="multi ? picks.includes(o.id) : model === o.id" name="i-lucide-check" />
            </ComboboxItem>
          </ComboboxViewport>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>
