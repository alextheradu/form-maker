<script setup lang="ts">
import { isChannelId } from "#shared/forms/logic";

const open = defineModel<boolean>("open", { default: false });
const { form, data } = useFormAdmin();
const s = computed(() => form.value!.settings);
const bot = computed(() => data.value!.integrations.slack);
const channel = ref("");
const hook = ref("");
watch(open, (v) => v && ((channel.value = s.value.slackChannelId), (hook.value = s.value.slackWebhookUrl)));
function save() {
  const c = channel.value.trim().toUpperCase();
  const h = hook.value.trim();
  if (c && !isChannelId(c)) return notifyError("Use a channel ID like C0123ABCDEF. It's at the bottom of the channel's details in Slack.");
  if (h && !/^https:\/\/hooks\.slack\.com\/services\//.test(h)) return notifyError("Slack webhook URLs start with https://hooks.slack.com/services/");
  Object.assign(s.value, { slackChannelId: c, slackWebhookUrl: h });
  open.value = false;
  notifySuccess(c || h ? "Slack connected" : "Slack disconnected");
}
</script>

<template>
  <UModal v-model:open="open" title="Slack" description="Posts a message for every new response." :ui="{ footer: 'justify-end' }">
    <template #body>
      <div class="grid gap-4">
        <UFormField v-if="bot" label="Channel ID" description="Invite the bot to the channel first."><UInput v-model="channel" placeholder="C0123ABCDEF" class="max-w-xs" /></UFormField>
        <UFormField :label="bot ? 'Or an incoming webhook URL' : 'Incoming webhook URL'"><UInput v-model="hook" placeholder="https://hooks.slack.com/services/…" /></UFormField>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" @click="save" />
    </template>
  </UModal>
</template>
