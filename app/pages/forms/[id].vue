<script setup lang="ts">
import { useEventListener, useIntervalFn } from "@vueuse/core";
// The frame around every tab of a form: name, tabs, undo, preview and publish.
definePageMeta({ middleware: "auth", layout: "blank" });
const route = useRoute();
const id = String(route.params.id);
const admin = createFormAdmin(id);
provideFormAdmin(admin);
const { form, saving, saveError, savedAt, can, problems } = admin;
try {
  await Promise.all([admin.load(), useMeta().load(), useMe().load()]);
} catch (e) {
  throw createError({ status: 404, statusText: (e as Error).message, fatal: true });
}
const editor = createEditor(admin);
provideEditor(editor);
useHead({ title: () => form.value?.title });

const tabs = computed(() =>
  [
    { label: "Edit", to: `/forms/${id}/edit`, min: "editor" as const },
    { label: "Integrate", to: `/forms/${id}/integrate`, min: "editor" as const },
    { label: "Settings", to: `/forms/${id}/settings`, min: "editor" as const },
    { label: "Share", to: `/forms/${id}/share`, min: "viewer" as const },
    { label: "Results", to: `/forms/${id}/results`, min: "viewer" as const },
  ].filter((t) => can(t.min)),
);
const editing = computed(() => route.path.endsWith("/edit"));
const status = computed(() => {
  if (saveError.value) return "Not saved";
  if (saving.value) return "Saving";
  return savedAt.value ? "Saved" : "";
});

const { ask } = useConfirm();
const publishing = ref(false);
const problemsOpen = ref(false);
async function publish() {
  if (problems.value.length) return void (problemsOpen.value = true);
  publishing.value = true;
  const first = !form.value!.published;
  try {
    await admin.publish();
    if (first) await navigateTo(`/forms/${id}/share`);
  } catch {
    // api() already showed why.
  } finally {
    publishing.value = false;
  }
}
const historyOpen = ref(false);
const previewOpen = ref(false);
async function preview() {
  await admin.flush();
  previewOpen.value = true;
}
async function discard() {
  if (await ask({ title: "Discard changes?", body: "The draft goes back to the published version.", confirm: "Discard", danger: true })) {
    await admin.discard();
    notifySuccess("Changes discarded");
  }
}
const menu = computed(() => [
  [
    { label: "Version history", icon: "i-lucide-history", onSelect: () => (historyOpen.value = true) },
    { label: "Discard changes", icon: "i-lucide-rotate-ccw", disabled: !form.value?.published || !form.value.dirty, onSelect: discard },
  ],
  [
    form.value?.status === "open"
      ? { label: "Close form", icon: "i-lucide-lock", onSelect: () => admin.setStatus("closed").then(() => notifySuccess("Form closed")) }
      : { label: "Open form", icon: "i-lucide-lock-open", disabled: !form.value?.published, onSelect: () => admin.setStatus("open").then(() => notifySuccess("Form opened")) },
    { label: "Open live form", icon: "i-lucide-external-link", disabled: !form.value?.published, to: admin.publicUrl.value, target: "_blank" },
  ],
]);

// Someone else, or a connected AI, may be changing this form too.
async function catchUp() {
  if (document.visibilityState !== "visible" || !can("editor")) return;
  if (await admin.catchUp().catch(() => false)) notifyInfo("Updated with changes made elsewhere");
}
const watching = useIntervalFn(catchUp, 5000, { immediate: false });
onMounted(watching.resume);

onBeforeRouteLeave(() => admin.flush());
useEventListener(import.meta.client ? window : null, "beforeunload", (e: BeforeUnloadEvent) => {
  if (saving.value || saveError.value) e.preventDefault();
});
</script>

<template>
  <div v-if="form" class="flex h-dvh flex-col overflow-hidden bg-muted">
    <header class="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-default bg-default px-3 max-md:pt-2 md:h-(--app-topbar) md:grid-cols-[1fr_auto_1fr]">
      <div class="flex min-w-0 items-center gap-1.5">
        <UButton to="/dashboard" color="neutral" variant="ghost" icon="i-lucide-chevron-left" aria-label="All forms" />
        <input v-if="can('editor')" v-model="form.title" class="field-sizing-content min-w-16 max-w-64 truncate rounded-md px-1.5 py-1 text-sm font-medium text-highlighted outline-none hover:bg-elevated focus:bg-elevated" aria-label="Form name" @keydown.enter="($event.target as HTMLInputElement).blur()" />
        <span v-else class="truncate text-sm font-medium">{{ form.title }}</span>
        <UBadge v-if="form.status === 'closed'" color="neutral" variant="subtle" label="Closed" size="sm" />
        <UBadge v-else-if="form.status === 'archived'" color="neutral" variant="subtle" label="Archived" size="sm" />
        <span class="hidden text-xs text-dimmed lg:inline" role="status" :class="saveError && 'text-error'">{{ status }}</span>
      </div>
      <nav class="flex items-stretch gap-1 max-md:order-last max-md:col-span-2 max-md:h-10 max-md:overflow-x-auto md:h-full" aria-label="Form">
        <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="flex items-center border-b-2 border-transparent px-3 pt-0.5 text-sm text-muted hover:text-default" active-class="border-primary! text-highlighted! font-medium">{{ t.label }}</NuxtLink>
      </nav>
      <div class="flex items-center justify-end gap-1.5">
        <template v-if="can('editor')">
          <template v-if="editing">
            <UTooltip text="Undo" :kbds="['meta', 'Z']"><UButton color="neutral" variant="ghost" icon="i-lucide-undo-2" aria-label="Undo" :disabled="!editor.canUndo.value" @click="editor.undo()" /></UTooltip>
            <UTooltip text="Redo" :kbds="['meta', 'shift', 'Z']"><UButton color="neutral" variant="ghost" icon="i-lucide-redo-2" aria-label="Redo" :disabled="!editor.canRedo.value" @click="editor.redo()" /></UTooltip>
          </template>
          <UDropdownMenu :items="menu" :content="{ align: 'end' }"><UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="More" /></UDropdownMenu>
          <UButton color="neutral" variant="outline" icon="i-lucide-play" label="Preview" size="sm" @click="preview" />
          <UPopover v-model:open="problemsOpen" :content="{ align: 'end' }" :ui="{ content: 'w-80 p-4' }">
            <template #anchor><UButton :label="form.published && !form.dirty ? 'Published' : 'Publish'" :disabled="form.published && !form.dirty" :loading="publishing" size="sm" @click="publish" /></template>
            <template #content>
              <p class="text-sm font-medium">Before you can publish</p>
              <ul class="mt-2 grid gap-1.5 text-sm text-muted"><li v-for="p in problems.slice(0, 8)" :key="p" class="flex gap-2"><UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0 text-warning" />{{ p }}</li></ul>
            </template>
          </UPopover>
        </template>
      </div>
    </header>
    <div class="min-h-0 flex-1"><NuxtPage /></div>
    <EditorHistory v-model:open="historyOpen" />
    <EditorPreview v-model:open="previewOpen" />
  </div>
</template>
