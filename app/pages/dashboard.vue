<script setup lang="ts">
import type { FormRow } from "~/composables/useForms";

definePageMeta({ middleware: "auth" });
useHead({ title: "Forms" });
const route = useRoute();
const { forms, folders, canCreate, refresh, moveTo } = useForms();
const { ask, prompt } = useConfirm();
const query = ref("");
const creating = ref(route.query.new === "1");
const folder = computed(() => folders.value.find((f) => f.id === route.query.folder));
const show = computed(() => (folder.value ? "folder" : String(route.query.show ?? "all")));
const heading = computed(() => folder.value?.name ?? ({ shared: "Shared with me", archived: "Archived" }[show.value] || "All forms"));

const rows = computed(() => {
  const q = query.value.trim().toLowerCase();
  return (forms.value ?? []).filter((f) => {
    if (q && !f.title.toLowerCase().includes(q)) return false;
    if (show.value === "archived") return f.status === "archived";
    if (f.status === "archived") return false;
    if (show.value === "shared") return !f.mine;
    return show.value !== "folder" || f.folderId === folder.value!.id;
  });
});

const STATE: Record<string, { label: string; color: "success" | "neutral" | "warning" }> = {
  open: { label: "Live", color: "success" },
  draft: { label: "Draft", color: "neutral" },
  closed: { label: "Closed", color: "neutral" },
  archived: { label: "Archived", color: "neutral" },
  upcoming: { label: "Scheduled", color: "warning" },
  full: { label: "Full", color: "warning" },
};
const stateOf = (f: FormRow) => STATE[f.published || f.status === "archived" ? f.state : "draft"] ?? STATE.closed!;
const linkTo = (f: FormRow) => `/forms/${f.id}/${f.role === "owner" || f.role === "editor" ? "edit" : "results"}`;

async function duplicate(f: FormRow) {
  const copy = await api<{ id: string }>(`/api/forms/${f.id}/duplicate`, { method: "POST" });
  await navigateTo(`/forms/${copy.id}/edit`);
}
async function setStatus(f: FormRow, status: "archived" | "closed") {
  await api(`/api/forms/${f.id}/status`, { method: "POST", body: { status } });
  notifySuccess(status === "archived" ? "Archived" : "Restored. Open it again when you're ready.");
  refresh();
}
async function remove(f: FormRow) {
  const ok = f.responses
    ? (await prompt({ title: `Delete ${f.title}?`, body: `This also deletes ${plural(f.responses, "response")} and every upload. It can't be undone.`, confirm: "Delete", danger: true, input: { label: `Type "${f.title}" to confirm`, match: f.title } })) !== null
    : await ask({ title: `Delete ${f.title}?`, body: "This can't be undone.", confirm: "Delete", danger: true });
  if (!ok) return;
  await api(`/api/forms/${f.id}${f.responses ? "?force=1" : ""}`, { method: "DELETE" });
  notifySuccess("Deleted");
  refresh();
}
function menu(f: FormRow) {
  const edit = f.role === "owner" || f.role === "editor";
  return [
    [
      { label: "Results", icon: "i-lucide-table", to: `/forms/${f.id}/results` },
      ...(f.published ? [{ label: "Copy link", icon: "i-lucide-link", onSelect: () => copyText(`${location.origin}/f/${f.slug}`, "Link copied") }] : []),
    ],
    [
      ...(edit ? [{ label: "Duplicate", icon: "i-lucide-copy", onSelect: () => duplicate(f) }] : []),
      ...(f.mine && folders.value.length
        ? [{ label: "Move to folder", icon: "i-lucide-folder", children: [...folders.value.map((x) => ({ label: x.name, type: "checkbox" as const, checked: f.folderId === x.id, onSelect: () => moveTo(f, x.id) })), { label: "No folder", type: "checkbox" as const, checked: !f.folderId, onSelect: () => moveTo(f, null) }] }]
        : []),
    ],
    edit
      ? [
          f.status === "archived" ? { label: "Restore", icon: "i-lucide-archive-restore", onSelect: () => setStatus(f, "closed") } : { label: "Archive", icon: "i-lucide-archive", onSelect: () => setStatus(f, "archived") },
          ...(f.role === "owner" ? [{ label: "Delete", icon: "i-lucide-trash-2", color: "error" as const, onSelect: () => remove(f) }] : []),
        ]
      : [],
  ].filter((g) => g.length);
}
</script>

<template>
  <div class="mx-auto max-w-5xl px-6 pb-16 md:pt-10">
    <header class="flex flex-wrap items-center gap-3">
      <h1 class="flex-1 text-xl font-semibold text-highlighted">{{ heading }}</h1>
      <UInput v-model="query" icon="i-lucide-search" placeholder="Search forms" class="w-56" />
      <UButton v-if="canCreate" icon="i-lucide-plus" label="New form" @click="creating = true" />
    </header>

    <div v-if="forms === null" class="mt-6 grid gap-2"><USkeleton v-for="i in 5" :key="i" class="h-14" /></div>
    <UEmpty
      v-else-if="!rows.length"
      class="mt-6"
      :icon="query ? 'i-lucide-search-x' : 'i-lucide-files'"
      :title="query ? `No forms match &quot;${query}&quot;` : show === 'archived' ? 'Nothing archived' : show === 'shared' ? 'Nothing shared with you yet' : show === 'folder' ? 'This folder is empty' : 'Create your first form'"
      :description="query || show !== 'all' ? undefined : 'Start from scratch, pick a template, or describe it and let AI write it.'"
      :actions="canCreate && !query && (show === 'all' || show === 'folder') ? [{ label: 'New form', icon: 'i-lucide-plus', onClick: () => void (creating = true) }] : []"
    />
    <table v-else class="mt-6 w-full text-sm">
      <thead class="border-b border-default text-left text-xs text-muted">
        <tr>
          <th class="py-2 font-normal">Name</th>
          <th class="w-28 font-normal">Status</th>
          <th class="w-32 font-normal max-sm:hidden">Responses</th>
          <th class="w-32 font-normal max-sm:hidden">Edited</th>
          <th class="w-10"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="f in rows" :key="f.id" class="group relative border-b border-default hover:bg-elevated/40">
          <td class="py-3 pr-4">
            <div class="flex items-center gap-3">
              <span class="grid size-9 shrink-0 place-items-center overflow-hidden rounded border border-default bg-cover" :style="{ background: f.swatch.image ? `center / cover url('${f.swatch.image}')` : f.swatch.bg.length > 1 ? `linear-gradient(135deg, ${f.swatch.bg.join(', ')})` : f.swatch.bg[0] }"><i class="h-1.5 w-4 rounded-full" :style="{ background: f.swatch.primary }" /></span>
              <NuxtLink :to="linkTo(f)" class="min-w-0 truncate font-medium text-highlighted after:absolute after:inset-0">{{ f.title }}</NuxtLink>
            </div>
          </td>
          <td><UBadge size="sm" variant="subtle" :color="stateOf(f).color" :label="stateOf(f).label" /></td>
          <td class="tabular-nums max-sm:hidden">{{ f.responses.toLocaleString("en-US") }}<span v-if="f.newResponses" class="ml-1.5 text-xs text-primary">{{ f.newResponses }} new</span></td>
          <td class="text-muted max-sm:hidden">{{ timeAgo(f.updatedAt) }}</td>
          <td class="relative z-10"><UDropdownMenu :items="menu(f)" :content="{ align: 'end' }"><UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="`${f.title} options`" /></UDropdownMenu></td>
        </tr>
      </tbody>
    </table>
    <NewFormModal v-model:open="creating" :folder-id="folder?.id" />
  </div>
</template>
