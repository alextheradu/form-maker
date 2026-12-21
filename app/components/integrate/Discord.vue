<script setup lang="ts">
import type { DiscordConfig, IntegrationView } from "#shared/integrations";

const props = defineProps<{ row: IntegrationView | null }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const { id } = useFormAdmin();
const open = ref(true);
const url = ref("");
const config = ref<DiscordConfig>({ mention: "", includeAnswers: true, ...(props.row?.config as DiscordConfig | undefined) });
const busy = ref(false);
async function save() {
  busy.value = true;
  try {
    await api(`/api/forms/${id}/integrations${props.row ? `/${props.row.id}` : ""}`, { method: props.row ? "PATCH" : "POST", body: { type: "discord", config: config.value, secret: url.value.trim() || undefined } });
    notifySuccess(props.row ? "Saved" : "Discord connected");
    emit("saved");
    open.value = false;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UModal v-model:open="open" title="Discord" description="Posts a message for every new response." :ui="{ footer: 'justify-end' }" @after:leave="emit('close')">
    <template #body>
      <div class="grid gap-4">
        <UFormField label="Webhook URL" description="In Discord: channel settings, Integrations, Webhooks, New webhook, Copy URL. It's stored encrypted."><UInput v-model="url" type="password" autocomplete="off" :placeholder="row ? 'Saved. Paste a new one to replace it.' : 'https://discord.com/api/webhooks/…'" /></UFormField>
        <UFormField label="Mention" description="Optional. @here, @everyone, or a role like <@&123456789>."><UInput v-model="config.mention" class="max-w-xs" /></UFormField>
        <PanelToggle v-model="config.includeAnswers" label="Include the answers" />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" :loading="busy" :disabled="!url.trim() && !row" @click="save" />
    </template>
  </UModal>
</template>
