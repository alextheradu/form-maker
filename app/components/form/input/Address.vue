<script setup lang="ts">
import type { AddressValue, FormField } from "#shared/forms/types";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [AddressValue] }>();
const v = computed<AddressValue>(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as AddressValue) : {}));
const PARTS: { key: keyof AddressValue; label: string; autocomplete: string; half?: boolean }[] = [
  { key: "line1", label: "Street address", autocomplete: "address-line1" },
  { key: "line2", label: "Apartment, suite, etc. (optional)", autocomplete: "address-line2" },
  { key: "city", label: "City", autocomplete: "address-level2", half: true },
  { key: "state", label: "State or region", autocomplete: "address-level1", half: true },
  { key: "postal", label: "Postal code", autocomplete: "postal-code", half: true },
  { key: "country", label: "Country", autocomplete: "country-name", half: true },
];
const parts = computed(() => {
  const on = props.field.addressParts ?? { line2: true, state: true, postal: true, country: true };
  return PARTS.filter((p) => p.key === "line1" || p.key === "city" || on[p.key as keyof typeof on]);
});
</script>

<template>
  <div class="fw-address">
    <input
      v-for="(p, i) in parts"
      :id="i === 0 ? inputId : undefined"
      :key="p.key"
      class="fw-input"
      :class="{ half: p.half }"
      :placeholder="p.label"
      :aria-label="p.label"
      :autocomplete="p.autocomplete"
      :value="v[p.key] ?? ''"
      :disabled="disabled"
      :aria-invalid="invalid"
      maxlength="200"
      @input="emit('update:modelValue', { ...v, [p.key]: ($event.target as HTMLInputElement).value })"
    />
  </div>
</template>
