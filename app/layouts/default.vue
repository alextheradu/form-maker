<script setup lang="ts">
// The dashboard: folders and account on the left, the page on the right.
const { me, load } = useMe();
const { meta, load: loadMeta } = useMeta();
await Promise.all([load().catch(() => null), loadMeta().catch(() => null)]);
const route = useRoute();
const { folders, refresh, createFolder, renameFolder, deleteFolder } = useForms();
if (import.meta.client) onMounted(refresh);
useHead({ titleTemplate: (t) => (t ? `${t} · ${meta.value?.appName ?? "Formwork"}` : (meta.value?.appName ?? "Formwork")) });

const { ask, prompt } = useConfirm();
const mobileOpen = ref(false);
watch(() => route.fullPath, () => (mobileOpen.value = false));

async function addFolder() {
  const name = await prompt({ title: "New folder", confirm: "Create", input: { label: "Name", placeholder: "Summer events" } });
  if (name) await navigateTo(`/dashboard?folder=${(await createFolder(name)).id}`);
}
const folderMenu = (f: { id: string; name: string }) => [
  [
    {
      label: "Rename",
      icon: "i-lucide-pencil",
      onSelect: async () => {
        const name = await prompt({ title: "Rename folder", confirm: "Rename", input: { label: "Name", value: f.name } });
        if (name) renameFolder(f.id, name);
      },
    },
    {
      label: "Delete",
      icon: "i-lucide-trash-2",
      color: "error" as const,
      onSelect: async () => {
        if (!(await ask({ title: `Delete ${f.name}?`, body: "The forms in it aren't deleted. They move back to All forms.", confirm: "Delete", danger: true }))) return;
        await deleteFolder(f.id);
        if (route.query.folder === f.id) navigateTo("/dashboard");
      },
    },
  ],
];
const keyOpen = ref(false);
const { open: appsOpen } = useAiApps();
const account = computed(() => [[{ label: me.value?.user?.email ?? "", type: "label" as const }], [...(me.value?.canCreate ? [{ label: "Connect your AI", icon: "i-lucide-plug", onSelect: () => void (appsOpen.value = true) }, { label: `${meta.value?.ai.name ?? "AI"} key`, icon: "i-lucide-key-round", onSelect: () => void (keyOpen.value = true) }] : []), { label: "Sign out", icon: "i-lucide-log-out", onSelect: () => logout() }]]);
const main = [
  { label: "All forms", icon: "i-lucide-files", to: "/dashboard", on: () => route.path === "/dashboard" && !route.query.folder && !route.query.show },
  { label: "Shared with me", icon: "i-lucide-users", to: "/dashboard?show=shared", on: () => route.query.show === "shared" },
  { label: "Archived", icon: "i-lucide-archive", to: "/dashboard?show=archived", on: () => route.query.show === "archived" },
];
const more = [
  { label: "Themes", icon: "i-lucide-palette", to: "/themes", on: () => route.path === "/themes" },
  { label: "My responses", icon: "i-lucide-inbox", to: "/me", on: () => route.path === "/me" },
];
const linkClass = (on: boolean) => ["flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm", on ? "bg-elevated font-medium text-highlighted" : "text-muted hover:bg-elevated/60 hover:text-default"];
</script>

<template>
  <div class="flex h-dvh bg-default">
    <aside class="fixed inset-y-0 left-0 z-40 flex w-60 -translate-x-full flex-col border-r border-default bg-muted transition-transform md:static md:translate-x-0" :class="mobileOpen && 'translate-x-0! shadow-xl'">
      <NuxtLink to="/dashboard" class="flex h-14 items-center px-4"><AppLogo /></NuxtLink>
      <nav class="scroll-area flex-1 px-2.5 pb-4" aria-label="Main">
        <NuxtLink v-for="l in main" :key="l.to" :to="l.to" :class="linkClass(l.on())"><UIcon :name="l.icon" class="size-4" />{{ l.label }}</NuxtLink>
        <div class="mt-5 flex items-center justify-between pl-2.5 text-xs text-muted">Folders<UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-plus" aria-label="New folder" @click="addFolder" /></div>
        <div v-for="f in folders" :key="f.id" class="group relative">
          <NuxtLink :to="`/dashboard?folder=${f.id}`" :class="linkClass(route.query.folder === f.id)"><UIcon name="i-lucide-folder" class="size-4 shrink-0" /><span class="truncate pr-6">{{ f.name }}</span></NuxtLink>
          <UDropdownMenu :items="folderMenu(f)"><UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="`${f.name} options`" class="absolute right-1 top-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100" /></UDropdownMenu>
        </div>
        <div class="mt-5 grid">
          <NuxtLink v-for="l in more" :key="l.to" :to="l.to" :class="linkClass(l.on())"><UIcon :name="l.icon" class="size-4" />{{ l.label }}</NuxtLink>
        </div>
      </nav>
      <div class="border-t border-default p-2.5">
        <UDropdownMenu :items="account" :content="{ side: 'top', align: 'start' }" :ui="{ content: 'w-54' }">
          <button type="button" class="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-elevated cursor-pointer">
            <UAvatar size="sm" :alt="me?.user?.name ?? me?.user?.email ?? '?'" />
            <span class="min-w-0 flex-1 truncate text-sm">{{ me?.user?.name ?? me?.user?.email }}</span>
            <UIcon name="i-lucide-chevrons-up-down" class="size-4 text-dimmed" />
          </button>
        </UDropdownMenu>
      </div>
    </aside>
    <AiKeyModal v-model:open="keyOpen" />
    <button v-if="mobileOpen" type="button" class="fixed inset-0 z-30 bg-black/30 md:hidden" aria-label="Close menu" @click="mobileOpen = false" />
    <main class="scroll-area min-w-0 flex-1">
      <UButton class="m-3 md:hidden" color="neutral" variant="ghost" icon="i-lucide-menu" aria-label="Menu" @click="mobileOpen = true" />
      <slot />
    </main>
  </div>
</template>
