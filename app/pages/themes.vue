<script setup lang="ts">
import type { Theme } from "#shared/theme/schema";
import { PRESETS } from "#shared/theme/presets";

definePageMeta({ middleware: "auth" });
useHead({ title: "Themes" });
type Saved = { id: string; name: string; theme: Theme };
const { data, refresh } = await useFetch<Saved[]>("/api/themes", { server: false });
const { ask } = useConfirm();
const aiOpen = ref(false);
async function use(theme: Theme) {
  const { id } = await api<{ id: string }>("/api/forms", { method: "POST", body: { template: "blank", theme } });
  await navigateTo(`/forms/${id}/edit`);
}
async function save(theme: Theme) {
  await api("/api/themes", { method: "POST", body: { name: theme.name, theme, source: { ai: true } } });
  notifySuccess("Saved to your themes");
  refresh();
}
async function remove(t: Saved) {
  if (!(await ask({ title: `Delete ${t.name}?`, body: "Forms already using it keep their look.", confirm: "Delete", danger: true }))) return;
  await api(`/api/themes/${t.id}`, { method: "DELETE" });
  refresh();
}
</script>

<template>
  <div class="mx-auto max-w-5xl px-6 pb-16 md:pt-10">
    <header class="flex items-center gap-3">
      <div class="flex-1">
        <h1 class="text-xl font-semibold text-highlighted">Themes</h1>
        <p class="mt-1 text-sm text-muted">Pick one to start a form with it. Save your own from the editor.</p>
      </div>
      <UButton color="neutral" variant="outline" icon="i-lucide-wand-sparkles" label="Design with AI" @click="aiOpen = true" />
    </header>
    <h2 class="mb-3 mt-8 text-sm font-medium">Yours</h2>
    <div v-if="data?.length" class="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <div v-for="t in data" :key="t.id" class="group relative">
        <ThemeCard :theme="t.theme" :name="t.name" @click="use(t.theme)" />
        <UButton size="xs" color="neutral" icon="i-lucide-trash-2" :aria-label="`Delete ${t.name}`" class="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" @click="remove(t)" />
      </div>
    </div>
    <p v-else-if="data" class="text-sm text-muted">You haven't saved any themes yet.</p>
    <h2 class="mb-3 mt-8 text-sm font-medium">Presets</h2>
    <div class="grid grid-cols-2 gap-4 sm:grid-cols-4"><ThemeCard v-for="p in PRESETS" :key="p.key" :theme="p.theme" :name="p.theme.name" @click="use(p.theme)" /></div>
    <ThemeAiDesigner v-model:open="aiOpen" @apply="save" />
  </div>
</template>
