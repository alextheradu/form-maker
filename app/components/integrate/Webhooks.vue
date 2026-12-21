<script setup lang="ts">
import type { WebhookEvent } from "#shared/forms/types";
import { newId } from "#shared/forms/fields";

const open = defineModel<boolean>("open", { default: false });
const { id, form } = useFormAdmin();
const hooks = computed(() => form.value!.settings.webhooks);
const EVENTS: { label: string; value: WebhookEvent }[] = [
  { label: "Submitted", value: "response.submitted" },
  { label: "Edited", value: "response.updated" },
  { label: "Decided", value: "response.decided" },
  { label: "Withdrawn", value: "response.withdrawn" },
];
type Delivery = { id: string; url: string; event: string; status: number | null; ok: boolean; error: string | null; createdAt: string };
const deliveries = ref<Delivery[]>([]);
const loadDeliveries = async () => (deliveries.value = await api<Delivery[]>(`/api/forms/${id}/webhooks/deliveries`, { toast: false }).catch(() => []));
watch(open, (v) => {
  if (!v) return void (form.value!.settings.webhooks = hooks.value.filter((w) => w.url.trim()));
  if (!hooks.value.length) add();
  loadDeliveries();
});
const add = () => hooks.value.push({ id: newId("w_"), url: "", events: ["response.submitted"], enabled: true });
const makeSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
const testing = ref<string | null>(null);
async function test(w: (typeof hooks.value)[number]) {
  testing.value = w.id;
  try {
    const res = await api<{ ok: boolean; error: string | null }>(`/api/forms/${id}/webhooks/test`, { method: "POST", body: { url: w.url, secret: w.secret } });
    res.ok ? notifySuccess("Test delivered") : notifyError(`Test failed: ${res.error}`);
    loadDeliveries();
  } finally {
    testing.value = null;
  }
}
</script>

<template>
  <USlideover v-model:open="open" title="Webhooks" description="Sends a JSON POST request whenever something happens to a response.">
    <template #body>
      <div class="grid gap-4">
        <div v-for="(w, i) in hooks" :key="w.id" class="grid gap-3 rounded-lg border border-default p-4">
          <UFormField label="URL"><UInput v-model="w.url" type="url" placeholder="https://" /></UFormField>
          <UFormField label="Send when a response is"><UCheckboxGroup v-model="w.events" orientation="horizontal" size="sm" :items="EVENTS" /></UFormField>
          <UFormField label="Signing secret" description="Requests carry an X-Formwork-Signature header: sha256= and the HMAC of the body.">
            <div class="flex gap-2"><UInput :model-value="w.secret ?? ''" class="font-mono" placeholder="Not signed" @update:model-value="w.secret = String($event) || undefined" /><UButton color="neutral" variant="outline" label="Generate" @click="w.secret = makeSecret()" /></div>
          </UFormField>
          <div class="flex items-center gap-2">
            <USwitch v-model="w.enabled" size="sm" label="On" class="flex-1" />
            <UButton size="sm" color="neutral" variant="outline" label="Send test" :disabled="!w.url" :loading="testing === w.id" @click="test(w)" />
            <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-trash-2" aria-label="Delete webhook" @click="hooks.splice(i, 1)" />
          </div>
        </div>
        <UButton color="neutral" variant="outline" icon="i-lucide-plus" label="Add webhook" class="justify-self-start" @click="add" />
        <section v-if="deliveries.length" class="mt-4">
          <h3 class="mb-2 text-sm font-medium">Recent deliveries</h3>
          <ul class="divide-y divide-default text-xs">
            <li v-for="d in deliveries" :key="d.id" class="flex items-center gap-2 py-2">
              <UIcon :name="d.ok ? 'i-lucide-circle-check' : 'i-lucide-circle-x'" :class="d.ok ? 'text-success' : 'text-error'" class="size-4 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{{ d.event }} <span class="text-muted">{{ d.error ?? d.status }}</span></span>
              <span class="text-muted">{{ timeAgo(d.createdAt) }}</span>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </USlideover>
</template>
