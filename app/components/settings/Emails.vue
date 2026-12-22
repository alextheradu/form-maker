<script setup lang="ts">
import { allFields } from "#shared/forms/logic";
import { messageTokens } from "#shared/forms/messages";
import { EMAIL } from "#shared/forms/fields";

const { form, data } = useFormAdmin();
const s = computed(() => form.value!.settings);
const enabled = computed(() => data.value!.integrations.email);
const notifyEmails = computed({
  get: () => s.value.notifyEmails,
  set: (v: string[]) => {
    if (v.some((x) => !EMAIL.test(x.trim()))) notifyError("That isn't an email address");
    s.value.notifyEmails = v.map((x) => x.trim().toLowerCase()).filter((x) => EMAIL.test(x));
  },
});
const tokens = computed(() => messageTokens(form.value!.definition, { decision: false }));
const sendTo = computed(() => [{ label: "Their Hack Club email", value: "account" }, ...allFields(form.value!.definition).filter((f) => f.type === "email").map((f) => ({ label: plain(f.label), value: f.id }))]);
</script>

<template>
  <div>
    <UAlert v-if="!enabled" color="neutral" variant="subtle" icon="i-lucide-mail" title="Email isn't set up on this server" description="Add SMTP_URL and SMTP_FROM to send these. Slack and Discord are under Integrate." class="mb-6" />
    <SettingsGroup title="Tell your team">
      <UFormField label="Email these people about every response"><UInputTags v-model="notifyEmails" add-on-blur placeholder="you@example.com" :disabled="!enabled" /></UFormField>
    </SettingsGroup>
    <SettingsGroup title="Email the respondent">
      <PanelToggle v-model="s.emailConfirmation.enabled" label="Send a confirmation" :disabled="!enabled" />
      <template v-if="s.emailConfirmation.enabled">
        <UFormField label="Send to"><USelect :model-value="s.emailConfirmation.fieldId ?? 'account'" :items="sendTo" class="max-w-xs" @update:model-value="s.emailConfirmation.fieldId = $event === 'account' ? undefined : $event" /></UFormField>
        <UFormField label="Subject"><SettingsTokenText v-model="s.emailConfirmation.subject" :tokens="tokens" label="Subject" line /></UFormField>
        <UFormField label="Message" description="Type { to fill in their Slack username, an answer and more."><SettingsTokenText v-model="s.emailConfirmation.body" :tokens="tokens" label="Message" :rows="5" /></UFormField>
        <PanelToggle v-model="s.emailConfirmation.includeAnswers" label="Include a copy of their answers" />
      </template>
    </SettingsGroup>
  </div>
</template>
