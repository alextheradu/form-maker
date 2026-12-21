<script setup lang="ts">
// Filled in from the device; people can change it.
import type { FormField } from "#shared/forms/types";
import { RUN } from "../context";
import { browserTimeZone, cityOf, fmtOffset, offsetMinutes, timeZones } from "#shared/forms/time";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const run = inject(RUN)!;
const zones = ref<{ zone: string; label: string }[]>([]);
onMounted(() => {
  const now = new Date();
  zones.value = timeZones()
    .map((z) => ({ zone: z, off: offsetMinutes(z, now) }))
    .sort((a, b) => a.off - b.off || a.zone.localeCompare(b.zone))
    .map(({ zone, off }) => ({ zone, label: `(${fmtOffset(off)}) ${cityOf(zone)}${zone.includes("/") ? `, ${zone.split("/")[0]}` : ""}` }));
  if (!props.modelValue && !props.disabled && !run.static) emit("update:modelValue", browserTimeZone());
});
</script>

<template>
  <select :id="inputId" class="fw-input" :value="(modelValue as string) ?? ''" :disabled="disabled" :aria-invalid="invalid" @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)">
    <option value="">Pick a time zone</option>
    <option v-if="modelValue && !zones.some((z) => z.zone === modelValue)" :value="modelValue as string">{{ modelValue }}</option>
    <option v-for="z in zones" :key="z.zone" :value="z.zone">{{ z.label }}</option>
  </select>
</template>
