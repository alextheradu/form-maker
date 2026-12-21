<script setup lang="ts">
// Picks one of the form's connected accounts, or connects one on the spot.
import { IntegrateAirtable, IntegrateCalendar, IntegrateStripe } from "#components";
import type { AirtableConfig, CalendarConfig, IntegrationType, IntegrationView, StripeConfig } from "#shared/integrations";

type Kind = Extract<IntegrationType, "airtable" | "stripe" | "calendar">;
const props = defineProps<{ type: Kind; optional?: boolean }>();
const model = defineModel<string | undefined>();
const { of, refresh, all } = useConnections(useFormAdmin().id);
onMounted(() => all.value ?? refresh());

const NAMES: Record<Kind, string> = { airtable: "Airtable", stripe: "Stripe", calendar: "Calendar" };
const DIALOGS = { airtable: IntegrateAirtable, stripe: IntegrateStripe, calendar: IntegrateCalendar };
const label = (i: IntegrationView, n: number) => {
  if (i.type === "calendar") return (i.config as CalendarConfig).name;
  if (i.type === "stripe") return (i.config as StripeConfig).publishableKey.includes("_test_") ? "Stripe (test)" : "Stripe (live)";
  return (i.config as AirtableConfig).baseName || `Airtable account${n ? ` ${n + 1}` : ""}`;
};
const NONE = "none";
const items = computed(() => [...(props.optional ? [{ label: "None", value: NONE }] : []), ...of(props.type).map((i, n) => ({ label: label(i, n), value: i.id }))]);
const adding = ref(false);
async function saved(row: IntegrationView) {
  await refresh();
  model.value = row.id;
}
const lost = computed(() => !!model.value && !!all.value && !of(props.type).some((i) => i.id === model.value));
</script>

<template>
  <div class="grid gap-1.5">
    <div class="flex gap-2">
      <USelect v-if="items.length" class="flex-1" :model-value="lost ? undefined : (model ?? (optional ? NONE : undefined))" :items="items" placeholder="Pick an account" :aria-label="`${NAMES[type]} account`" @update:model-value="model = $event === NONE ? undefined : $event" />
      <UButton color="neutral" variant="outline" size="sm" :icon="items.length > (optional ? 1 : 0) ? 'i-lucide-plus' : undefined" :label="items.length > (optional ? 1 : 0) ? undefined : `Connect ${NAMES[type].toLowerCase() === 'calendar' ? 'a calendar' : NAMES[type]}`" :aria-label="`Connect ${NAMES[type]}`" @click="adding = true" />
    </div>
    <p v-if="lost" class="text-xs text-error">That account isn't connected anymore. Pick another.</p>
    <component :is="DIALOGS[type]" v-if="adding" :row="null" v-bind="type === 'airtable' ? { accountOnly: true } : {}" @close="adding = false" @saved="saved" />
  </div>
</template>
