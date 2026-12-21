<script setup lang="ts">
const admin = useFormAdmin();
const { form, data, can } = admin;
const { ask, prompt } = useConfirm();
const archived = computed(() => form.value!.status === "archived");
const total = computed(() => Object.entries(data.value!.counts).reduce((n, [status, c]) => (status === "draft" ? n : n + c), 0));

async function toggleArchive() {
  await admin.setStatus(archived.value ? "closed" : "archived");
  notifySuccess(archived.value ? "Archived" : "Restored. Open it again when you're ready.");
}
async function remove() {
  const title = form.value!.title;
  const ok = total.value
    ? (await prompt({ title: "Delete this form?", body: `This also deletes ${plural(total.value, "response")} and every upload. It can't be undone.`, confirm: "Delete", danger: true, input: { label: `Type "${title}" to confirm`, match: title } })) !== null
    : await ask({ title: "Delete this form?", body: "This can't be undone.", confirm: "Delete", danger: true });
  if (!ok) return;
  await api(`/api/forms/${admin.id}${total.value ? "?force=1" : ""}`, { method: "DELETE" });
  notifySuccess("Deleted");
  await navigateTo("/dashboard");
}
</script>

<template>
  <SettingsGroup title="Archive or delete">
    <div class="flex items-center justify-between gap-6">
      <div><p class="text-sm">{{ archived ? "Restore this form" : "Archive this form" }}</p><p class="mt-0.5 text-xs text-muted">Archived forms stop taking responses and leave your list. Nothing is deleted.</p></div>
      <UButton color="neutral" variant="outline" :label="archived ? 'Restore' : 'Archive'" @click="toggleArchive" />
    </div>
    <USeparator />
    <div class="flex items-center justify-between gap-6">
      <div><p class="text-sm">Delete this form</p><p class="mt-0.5 text-xs text-muted">{{ can("owner") ? "Removes the form, its responses and uploads for good." : "Only the owner can delete it." }}</p></div>
      <UButton color="error" variant="outline" label="Delete" :disabled="!can('owner')" @click="remove" />
    </div>
  </SettingsGroup>
</template>
