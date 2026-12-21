<script setup lang="ts">
import type { CalendarConfig, IntegrationView } from "#shared/integrations";

const props = defineProps<{ row: IntegrationView | null }>();
const emit = defineEmits<{ close: []; saved: [row: IntegrationView] }>();
const { id } = useFormAdmin();
const open = ref(true);
const name = ref((props.row?.config as CalendarConfig | undefined)?.name ?? "");
const address = ref("");
const busy = ref(false);
async function save() {
  busy.value = true;
  try {
    const { integration } = await api<{ integration: IntegrationView }>(`/api/forms/${id}/integrations${props.row ? `/${props.row.id}` : ""}`, { method: props.row ? "PATCH" : "POST", body: { type: "calendar", config: { name: name.value }, secret: address.value.trim() || undefined } });
    notifySuccess(props.row ? "Saved" : "Calendar connected");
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
  <UModal v-model:open="open" title="Calendar" description="Hides scheduling times when you're busy." :ui="{ footer: 'justify-end' }" @after:leave="emit('close')">
    <template #body>
      <div class="grid gap-4">
        <UFormField label="Name"><UInput v-model="name" placeholder="Work" class="max-w-xs" /></UFormField>
        <UFormField label="Private iCal address" description="In Google Calendar: calendar settings, Integrate calendar, Secret address in iCal format. Outlook, Apple and Fastmail have one too. It's stored encrypted, and only busy times are used."><UInput v-model="address" type="password" autocomplete="off" :placeholder="row ? 'Saved. Paste a new one to replace it.' : 'https://calendar.google.com/calendar/ical/…'" /></UFormField>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" :loading="busy" :disabled="!address.trim() && !row" @click="save" />
    </template>
  </UModal>
</template>
