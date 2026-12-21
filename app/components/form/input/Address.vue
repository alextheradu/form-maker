<script setup lang="ts">
import type { AddressValue, FormField } from "#shared/forms/types";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const v = computed<AddressValue>(() => (props.modelValue && typeof props.modelValue === "object" && !Array.isArray(props.modelValue) ? (props.modelValue as AddressValue) : {}));
const parts = computed(() => props.field.addressParts ?? { line2: true, state: true, postal: true, country: true });
const set = (k: keyof AddressValue, val: string) => emit("update:modelValue", { ...v.value, [k]: val });
</script>

<template>
  <div class="fw-address">
    <input :id="inputId" class="fw-input" placeholder="Street address" autocomplete="address-line1" :value="v.line1 ?? ''" :disabled="disabled" @input="set('line1', ($event.target as HTMLInputElement).value)" />
    <input v-if="parts.line2" class="fw-input" placeholder="Apartment, suite… (optional)" autocomplete="address-line2" :value="v.line2 ?? ''" :disabled="disabled" @input="set('line2', ($event.target as HTMLInputElement).value)" />
    <input class="fw-input" :class="parts.state ? 'a-half' : ''" placeholder="City" autocomplete="address-level2" :value="v.city ?? ''" :disabled="disabled" @input="set('city', ($event.target as HTMLInputElement).value)" />
    <input v-if="parts.state" class="fw-input a-half" placeholder="State / region" autocomplete="address-level1" :value="v.state ?? ''" :disabled="disabled" @input="set('state', ($event.target as HTMLInputElement).value)" />
    <input v-if="parts.postal" class="fw-input" :class="parts.country ? 'a-half' : ''" placeholder="Postal code" autocomplete="postal-code" :value="v.postal ?? ''" :disabled="disabled" @input="set('postal', ($event.target as HTMLInputElement).value)" />
    <input v-if="parts.country" class="fw-input" :class="parts.postal ? 'a-half' : ''" placeholder="Country" autocomplete="country-name" :value="v.country ?? ''" :disabled="disabled" @input="set('country', ($event.target as HTMLInputElement).value)" />
  </div>
</template>
