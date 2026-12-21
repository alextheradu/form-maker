<script setup lang="ts">
import type { MemberRole } from "#shared/forms/types";
import type { AdminData } from "~/composables/useFormAdmin";

const admin = useFormAdmin();
const { data, can } = admin;
const { ask, prompt } = useConfirm();
const ROLES: { label: string; value: MemberRole; description: string }[] = [
  { label: "Editor", value: "editor", description: "Edits the form and decides responses" },
  { label: "Reviewer", value: "reviewer", description: "Reads, scores and decides responses" },
  { label: "Viewer", value: "viewer", description: "Reads responses" },
];
const who = ref("");
const role = ref<MemberRole>("editor");
const adding = ref(false);
async function add() {
  adding.value = true;
  try {
    const { member } = await api<{ member: AdminData["members"][number] }>(`/api/forms/${admin.id}/members`, { method: "POST", body: { who: who.value, role: role.value } });
    data.value!.members = [...data.value!.members.filter((m) => m.email !== member.email), member];
    who.value = "";
    notifySuccess(member.userId ? `Added ${member.name ?? member.email}` : `${member.email} gets access when they sign in`);
  } finally {
    adding.value = false;
  }
}
async function change(m: AdminData["members"][number], next: MemberRole) {
  await api(`/api/forms/${admin.id}/members`, { method: "POST", body: { who: m.email, role: next } });
  m.role = next;
}
async function remove(m: AdminData["members"][number]) {
  const self = m.email === data.value!.me.email?.toLowerCase();
  if (!(await ask({ title: self ? "Leave this form?" : `Remove ${m.name ?? m.email}?`, body: "They lose access right away.", confirm: self ? "Leave" : "Remove", danger: true }))) return;
  await api(`/api/forms/${admin.id}/members?email=${encodeURIComponent(m.email)}`, { method: "DELETE" });
  if (self) return navigateTo("/dashboard");
  data.value!.members = data.value!.members.filter((x) => x.email !== m.email);
}
async function transfer() {
  const email = await prompt({ title: "Transfer ownership", body: "They become the owner and you stay on as an editor. They need to have signed in here before.", confirm: "Transfer", danger: true, input: { label: "Their email", placeholder: "name@example.com" } });
  if (!email) return;
  await admin.flush();
  await api(`/api/forms/${admin.id}/transfer`, { method: "POST", body: { email } });
  notifySuccess("Ownership transferred");
  await admin.load();
}
</script>

<template>
  <SettingsGroup title="Collaborators" :description="can('owner') ? undefined : 'Only the owner can add or change people.'">
    <form v-if="can('owner')" class="flex gap-2" @submit.prevent="who.trim() && add()">
      <UInput v-model="who" placeholder="Email or Slack ID" class="flex-1" aria-label="Email or Slack ID" />
      <USelect v-model="role" :items="ROLES" class="w-32" aria-label="Role" :ui="{ content: 'min-w-64' }" />
      <UButton type="submit" label="Add" :disabled="!who.trim()" :loading="adding" />
    </form>
    <ul class="divide-y divide-default">
      <li v-if="data!.owner" class="flex items-center gap-3 py-2.5">
        <UAvatar size="sm" :alt="data!.owner.name ?? data!.owner.email ?? '?'" />
        <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ data!.owner.name ?? data!.owner.email }}</span><span class="block truncate text-xs text-muted">{{ data!.owner.email }}</span></span>
        <span class="pr-2 text-sm text-muted">Owner</span>
      </li>
      <li v-for="m in data!.members" :key="m.email" class="flex items-center gap-3 py-2.5">
        <UAvatar size="sm" :alt="m.name ?? m.email" />
        <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ m.name ?? m.email }}</span><span class="block truncate text-xs text-muted">{{ m.userId ? m.email : "Hasn't signed in yet" }}</span></span>
        <USelect v-if="can('owner')" :model-value="m.role" :items="ROLES" class="w-32" :aria-label="`Role of ${m.name ?? m.email}`" :ui="{ content: 'min-w-64' }" @update:model-value="change(m, $event)" />
        <span v-else class="text-sm capitalize text-muted">{{ m.role }}</span>
        <UButton v-if="can('owner') || m.email === data!.me.email?.toLowerCase()" color="neutral" variant="ghost" icon="i-lucide-x" :aria-label="`Remove ${m.name ?? m.email}`" @click="remove(m)" />
      </li>
    </ul>
    <UButton v-if="can('owner')" color="neutral" variant="outline" size="sm" label="Transfer ownership" class="justify-self-start" @click="transfer" />
  </SettingsGroup>
</template>
