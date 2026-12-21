<script setup lang="ts">
const { form, data } = useFormAdmin();
const s = computed(() => form.value!.settings);
</script>

<template>
  <div>
    <SettingsGroup title="Submitting">
      <PanelToggle v-model="s.oneResponse" label="One response per person" :description="s.access === 'signed_in' ? 'Checked by Hack Club account.' : 'Checked by browser. Require sign-in to check by account.'" />
      <PanelToggle v-model="s.allowEdits" label="Let people edit their response" :description="s.reviewable ? 'Until someone starts reviewing it.' : 'Until the form closes.'" />
      <PanelToggle v-model="s.allowWithdraw" label="Let people withdraw their response" />
      <PanelToggle v-model="s.captcha" label="Captcha" :description="data?.integrations.captcha ? 'Blocks bots before a response is sent.' : 'Needs TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY on the server.'" :disabled="!data?.integrations.captcha" />
    </SettingsGroup>
    <SettingsGroup title="Filling it in">
      <PanelToggle v-model="s.saveDrafts" label="Save unfinished responses" description="People can pick up where they left off, and you can see them under In progress." />
      <PanelToggle v-model="s.showProgress" label="Show progress" />
      <PanelToggle v-model="s.allowBack" label="Allow going back" />
    </SettingsGroup>
    <SettingsGroup title="After submitting" description="Shown when the form has no ending of its own.">
      <UFormField label="Message"><UTextarea v-model="s.confirmation" autoresize :rows="2" /></UFormField>
    </SettingsGroup>
  </div>
</template>
