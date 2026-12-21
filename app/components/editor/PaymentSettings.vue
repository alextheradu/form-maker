<script setup lang="ts">
import type { FormField, PaymentConfig } from "#shared/forms/types";
import { CURRENCIES } from "#shared/forms/money";

const props = defineProps<{ field: FormField }>();
const editor = useEditor();
const p = computed<PaymentConfig>(() => props.field.payment ?? { currency: "usd", amount: 10 });
const set = (patch: Partial<PaymentConfig>) => editor.patchField(props.field.id, { payment: { ...p.value, ...patch } });
const FIXED = "fixed";
const from = computed(() => [{ label: "A fixed price", value: FIXED }, ...(editor.def.value.variables ?? []).map((v) => ({ label: v.name, value: v.id }))]);
</script>

<template>
  <UFormField label="Stripe account"><EditorConnectionSelect :model-value="p.connectionId" type="stripe" @update:model-value="set({ connectionId: $event })" /></UFormField>
  <UFormField label="Charge" :description="from.length > 1 ? undefined : 'To charge a total worked out from the answers, add it under Calculations.'"><USelect :model-value="p.variable ?? FIXED" :items="from" @update:model-value="set($event === FIXED ? { variable: undefined, amount: p.amount ?? 10 } : { variable: $event, amount: undefined })" /></UFormField>
  <div class="grid grid-cols-2 gap-3">
    <UFormField v-if="!p.variable" label="Price"><PanelNum :model-value="p.amount" :min="0" :max="100000" @update:model-value="set({ amount: $event ?? 0 })" /></UFormField>
    <UFormField label="Currency"><USelect :model-value="p.currency" :items="CURRENCIES.map((c) => ({ label: c.toUpperCase(), value: c as string }))" @update:model-value="set({ currency: $event })" /></UFormField>
  </div>
</template>
