<script setup lang="ts">
import type { FormField } from "#shared/forms/types";
import { BLOCKS, DAYS } from "#shared/forms/time";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const picks = computed<string[]>(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []));
const toggle = (slot: string) => emit("update:modelValue", picks.value.includes(slot) ? picks.value.filter((s) => s !== slot) : [...picks.value, slot]);
</script>

<template>
  <div :id="inputId" class="fw-table-wrap">
    <table class="fw-avail">
      <thead>
        <tr>
          <td />
          <th v-for="d in DAYS" :key="d.key" scope="col">{{ d.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="b in BLOCKS" :key="b.key">
          <th scope="row">{{ b.label }}<small>{{ b.hours }}</small></th>
          <td v-for="d in DAYS" :key="d.key">
            <button type="button" :aria-pressed="picks.includes(`${d.key}-${b.key}`)" :aria-label="`${d.label} ${b.label}`" :disabled="disabled" @click="toggle(`${d.key}-${b.key}`)"><UIcon name="i-lucide-check" /></button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
