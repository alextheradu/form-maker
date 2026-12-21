<script setup lang="ts">
import type { IntegrationView, StripeConfig } from "#shared/integrations";

const props = defineProps<{ row: IntegrationView | null }>();
const emit = defineEmits<{ close: []; saved: [row: IntegrationView] }>();
const { id } = useFormAdmin();
const open = ref(true);
const publishableKey = ref((props.row?.config as StripeConfig | undefined)?.publishableKey ?? "");
const secret = ref("");
const busy = ref(false);
async function save() {
  busy.value = true;
  try {
    const { integration } = await api<{ integration: IntegrationView }>(`/api/forms/${id}/integrations${props.row ? `/${props.row.id}` : ""}`, { method: props.row ? "PATCH" : "POST", body: { type: "stripe", config: { publishableKey: publishableKey.value.trim() }, secret: secret.value.trim() || undefined } });
    notifySuccess(props.row ? "Saved" : "Stripe connected");
    emit("saved", integration);
    open.value = false;
  } catch {
    // api() already showed why.
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UModal v-model:open="open" title="Stripe" description="Takes card payments into your own Stripe account." :ui="{ footer: 'justify-end' }" @after:leave="emit('close')">
    <template #body>
      <div class="grid gap-4">
        <p class="text-sm text-muted">Find both keys in Stripe under Developers, API keys. Start with test keys, and check a payment works before switching to live ones.</p>
        <UFormField label="Publishable key"><UInput v-model="publishableKey" class="font-mono" placeholder="pk_test_…" autocomplete="off" /></UFormField>
        <UFormField label="Secret key" description="A restricted key works too, with write access to PaymentIntents. It's stored encrypted."><UInput v-model="secret" type="password" class="font-mono" autocomplete="off" :placeholder="row ? 'Saved. Paste a new one to replace it.' : 'sk_test_…'" /></UFormField>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" :loading="busy" :disabled="!publishableKey.trim() || (!secret.trim() && !row)" @click="save" />
    </template>
  </UModal>
</template>
