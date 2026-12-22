<script setup lang="ts">
import type { MessageKind } from "#shared/forms/types";
import { MESSAGE_KINDS, MESSAGE_LABEL, defaultMessage, messageTokens, missingAnswers, renderPlain } from "#shared/forms/messages";
import { allFields, isChannelId } from "#shared/forms/logic";

const { id, form, data } = useFormAdmin();
const s = computed(() => form.value!.settings);
const canMessage = computed(() => data.value!.integrations.slack || data.value!.integrations.email);
const kind = ref<MessageKind>("accepted");
const message = computed({
  get: () => s.value.messages[kind.value] ?? defaultMessage(kind.value),
  set: (v) => {
    const { [kind.value]: _, ...rest } = s.value.messages;
    s.value.messages = v.trim() && v !== defaultMessage(kind.value) ? { ...rest, [kind.value]: v } : rest;
  },
});
const tokens = computed(() => messageTokens(form.value!.definition, { decision: kind.value !== "received" }));
const missing = computed(() => missingAnswers(message.value, form.value!.definition));
const answer = (key: string) => `[${plain(allFields(form.value!.definition).find((f) => f.ref === key || f.id === key)?.label ?? "nothing")}]`;
const sample = computed(() => renderPlain(message.value, { name: "Orpheus Dino", slackName: "orpheus", email: "orpheus@hackclub.com", answer, form: form.value!.title, reviewerSlackId: null, reviewerName: data.value!.me.name, note: kind.value === "received" ? null : "Great work on the README.", link: data.value!.url }));
const channels = computed({
  get: () => s.value.acceptSlackChannels,
  set: (v: string[]) => {
    const ids = v.map((x) => x.trim().toUpperCase());
    if (ids.some((x) => !isChannelId(x))) notifyError("Use channel IDs, like C0123ABCDEF. Find them at the bottom of a channel's details in Slack.");
    s.value.acceptSlackChannels = ids.filter(isChannelId);
  },
});
</script>

<template>
  <div>
    <SettingsGroup title="Decisions">
      <PanelToggle v-model="s.reviewable" label="Review responses" description="Accept, reject or ask for more. People can check where their response is at." />
      <template v-if="s.reviewable">
        <PanelToggle v-model="s.blindReview" label="Offer blind review" description="Shows one response at a time with names hidden." />
        <PanelToggle v-model="s.allowSelfDecide" label="Let reviewers decide their own response" description="Useful for testing." />
      </template>
    </SettingsGroup>
    <SettingsScoring v-if="s.reviewable" />
    <SettingsGroup v-if="s.reviewable" title="Messages" :description="data!.integrations.slack ? 'Sent as a Slack DM, or by email when there is no Slack ID.' : canMessage ? 'Sent by email.' : 'Needs a Slack bot, or email set up on the server.'">
      <p v-if="!data!.integrations.slack" class="text-sm text-muted">To message people on Slack, <NuxtLink :to="`/forms/${id}/integrate`" class="text-primary hover:underline">connect your bot</NuxtLink>.</p>
      <PanelToggle v-model="s.notifyOnSubmit" label="Confirm when a response arrives" :disabled="!canMessage" />
      <PanelToggle v-model="s.notifyOnDecision" label="Tell people about decisions" :disabled="!canMessage" />
      <div v-if="s.notifyOnSubmit || s.notifyOnDecision" class="grid grid-cols-[minmax(0,1fr)] gap-3">
        <UTabs v-model="kind" class="overflow-x-auto" size="xs" color="neutral" :content="false" :items="MESSAGE_KINDS.map((k) => ({ label: MESSAGE_LABEL[k], value: k }))" />
        <SettingsTokenText v-model="message" :tokens="tokens" label="Message" />
        <p class="text-xs text-muted">Type <code>{</code> to fill in their Slack username, an answer and more.</p>
        <p v-if="missing.length" class="text-xs text-error">{{ missing.join(", ") }} {{ missing.length === 1 ? "isn't" : "aren't" }} on this form anymore and will be blank.</p>
        <div class="whitespace-pre-wrap rounded-md bg-elevated/60 px-3 py-2.5 text-sm">{{ sample }}</div>
      </div>
    </SettingsGroup>
    <SettingsGroup v-if="s.reviewable" title="When accepted">
      <UFormField label="Invite to Slack channels" :description="data!.integrations.slack ? 'Channel IDs. The bot has to be in private channels.' : 'Connect your Slack bot under Integrate first.'"><UInputTags v-model="channels" :disabled="!data!.integrations.slack" placeholder="C0123ABCDEF" /></UFormField>
    </SettingsGroup>
  </div>
</template>
