<script setup lang="ts">
const admin = useFormAdmin();
const form = computed(() => admin.form.value!);
const s = computed(() => form.value.settings);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const isOpen = computed({ get: () => form.value.status === "open", set: (on) => void admin.setStatus(on ? "open" : "closed") });
const signIn = computed({
  get: () => s.value.access === "signed_in" || s.value.verifiedOnly || s.value.yswsOnly || s.value.allowlist.length > 0,
  set: (on) => Object.assign(s.value, on ? { access: "signed_in" } : { access: "public", verifiedOnly: false, yswsOnly: false, allowlist: [] }),
});
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const setDate = (key: "opensAt" | "closesAt", v: string) => (s.value[key] = v ? new Date(v).toISOString() : null);
const allowlist = computed({ get: () => s.value.allowlist, set: (v: string[]) => (s.value.allowlist = [...new Set(v.flatMap((x) => x.split(/[\s,]+/)).map((x) => x.trim().toLowerCase()).filter(Boolean))]) });

const password = ref("");
const busy = ref(false);
async function setPassword(value: string | null) {
  busy.value = true;
  try {
    const res = await api<{ hasPassword: boolean }>(`/api/forms/${admin.id}/password`, { method: "POST", body: { password: value } });
    form.value.hasPassword = res.hasPassword;
    password.value = "";
    notifySuccess(res.hasPassword ? "Password set" : "Password removed");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <SettingsGroup title="Availability">
      <PanelToggle v-model="isOpen" label="Accept responses" :description="form.published ? undefined : 'Publish the form first.'" :disabled="!form.published" />
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Opens" :description="`Your time (${zone})`"><UInput type="datetime-local" :model-value="toLocal(s.opensAt)" @change="setDate('opensAt', ($event.target as HTMLInputElement).value)" /></UFormField>
        <UFormField label="Closes" :description="`Your time (${zone})`"><UInput type="datetime-local" :model-value="toLocal(s.closesAt)" @change="setDate('closesAt', ($event.target as HTMLInputElement).value)" /></UFormField>
        <UFormField label="Response limit" description="Closes the form once it has this many."><PanelNum :model-value="s.responseLimit" :min="1" :step="1" placeholder="No limit" @update:model-value="s.responseLimit = $event ?? null" /></UFormField>
      </div>
      <UFormField label="Message when closed"><UTextarea v-model="s.closedMessage" autoresize :rows="2" /></UFormField>
    </SettingsGroup>

    <SettingsGroup title="Who can respond">
      <PanelToggle v-model="signIn" label="Require Hack Club sign-in" description="You'll know who sent each response." />
      <template v-if="signIn">
        <PanelToggle v-model="s.verifiedOnly" label="Verified accounts only" description="Hack Club has checked their ID." />
        <PanelToggle v-model="s.yswsOnly" label="YSWS-eligible accounts only" description="They can receive prizes from You Ship, We Ship programs." />
        <UFormField label="Only these people" description="Emails or Slack IDs. Leave empty to allow anyone who meets the rules above."><UInputTags v-model="allowlist" add-on-paste add-on-blur placeholder="name@example.com" /></UFormField>
      </template>
      <UFormField label="Password" :description="form.hasPassword ? 'A password is set.' : 'People enter it before they see the form.'">
        <form class="flex gap-2" @submit.prevent="setPassword(password)">
          <UInput v-model="password" type="password" autocomplete="new-password" :placeholder="form.hasPassword ? 'New password' : 'No password'" class="max-w-xs" />
          <UButton type="submit" color="neutral" variant="outline" :label="form.hasPassword ? 'Change' : 'Set'" :disabled="!password" :loading="busy" />
          <UButton v-if="form.hasPassword" color="neutral" variant="ghost" label="Remove" @click="setPassword(null)" />
        </form>
      </UFormField>
    </SettingsGroup>
  </div>
</template>
