<script setup lang="ts">
definePageMeta({ middleware: "auth" });
const route = useRoute();
const id = String(route.params.id);
const ctx = createFormAdmin(id);
provideFormAdmin(ctx);
const { data, form, can, saving, saveError, problems } = ctx;
const loadError = ref<string | null>(null);
await ctx.load().catch((e) => (loadError.value = (e as Error).message));
useHead({ title: () => form.value?.title ?? "Form" });

const tabs = computed(() => {
  const t: { to: string; label: string; badge?: number }[] = [];
  if (can("editor")) t.push({ to: `/forms/${id}/edit`, label: "Build" }, { to: `/forms/${id}/design`, label: "Design" }, { to: `/forms/${id}/settings`, label: "Settings" }, { to: `/forms/${id}/share`, label: "Share" });
  const n = data.value?.counts ?? {};
  t.push({ to: `/forms/${id}/responses`, label: "Responses", badge: n.submitted ?? 0 }, { to: `/forms/${id}/summary`, label: "Summary" }, { to: `/forms/${id}/analytics`, label: "Analytics" });
  return t;
});
if (route.path === `/forms/${id}` || route.path === `/forms/${id}/`) await navigateTo(can("editor") ? `/forms/${id}/edit` : `/forms/${id}/responses`, { replace: true });

const state = computed(() => {
  const f = form.value;
  if (!f) return "draft";
  if (f.status === "archived") return "archived";
  if (!f.published) return "draft";
  return f.status;
});
const publishing = ref(false);
async function publish() {
  if (problems.value.length) {
    useToast().error(problems.value[0]!);
    return;
  }
  publishing.value = true;
  try {
    await ctx.publish();
  } finally {
    publishing.value = false;
  }
}
const { confirm } = useConfirm();
async function discard() {
  if (await confirm({ title: "Discard unpublished changes?", body: "The draft goes back to what's live now. This can't be undone.", confirm: "Discard", danger: true })) await ctx.discard();
}
async function toggleOpen() {
  if (!form.value) return;
  await ctx.setStatus(form.value.status === "open" ? "closed" : "open");
  useToast().success(form.value.status === "open" ? "Taking responses again" : "Closed. Nobody new can respond.");
}
const fullBleed = computed(() => /\/(edit|design)$/.test(route.path));
onBeforeRouteLeave(() => ctx.flush());
if (import.meta.client) {
  const warn = (e: BeforeUnloadEvent) => {
    if (saving.value) e.preventDefault();
  };
  onMounted(() => window.addEventListener("beforeunload", warn));
  onBeforeUnmount(() => window.removeEventListener("beforeunload", warn));
}
</script>

<template>
  <div v-if="loadError" class="page">
    <div class="empty">
      <h3>{{ loadError }}</h3>
      <NuxtLink to="/dashboard" class="btn" style="margin-top: 12px">Back to your forms</NuxtLink>
    </div>
  </div>
  <div v-else-if="form && data" class="form-admin" :class="{ 'full-bleed': fullBleed }">
    <header class="fa-head">
      <div class="fa-title-row">
        <NuxtLink to="/dashboard" class="btn btn-ghost btn-sm btn-icon" aria-label="All forms">←</NuxtLink>
        <input v-if="can('editor')" v-model="form.title" class="fa-title" aria-label="Form title" maxlength="200" />
        <h1 v-else class="fa-title">{{ form.title }}</h1>
        <UiStatus :value="state" :label="state === 'draft' ? 'Draft' : undefined" />
        <span v-if="can('editor')" class="fa-save small muted" :class="{ error: saveError }">
          <template v-if="saving"><span class="spinner" style="width: 10px; height: 10px" /> Saving…</template>
          <template v-else-if="saveError">Not saved</template>
          <template v-else-if="form.dirty && form.published">Unpublished changes</template>
          <template v-else>Saved</template>
        </span>
        <div class="grow" />
        <a :href="ctx.previewUrl.value" target="_blank" class="btn btn-sm">Preview</a>
        <template v-if="can('editor')">
          <UiMenu>
            <button v-if="form.published && form.status !== 'archived'" @click="toggleOpen">{{ form.status === "open" ? "Close form" : "Reopen form" }}</button>
            <button v-if="form.dirty && form.published" @click="discard">Discard unpublished changes</button>
            <a :href="`/api/forms/${id}/export`">Download CSV</a>
          </UiMenu>
          <button class="btn btn-primary btn-sm" :disabled="publishing || (form.published && !form.dirty)" :title="problems[0]" @click="publish">
            <span v-if="publishing" class="spinner" style="width: 12px; height: 12px" />
            {{ !form.published ? "Publish" : form.dirty ? "Publish changes" : "Published" }}
          </button>
        </template>
      </div>
      <nav class="tabs fa-tabs">
        <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to">
          {{ t.label }}
          <span v-if="t.badge" class="badge tone-blue" style="margin-left: 4px; height: 18px">{{ t.badge }}</span>
        </NuxtLink>
      </nav>
    </header>
    <div class="fa-body">
      <NuxtPage />
    </div>
  </div>
</template>

<style>
.form-admin {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - var(--topbar));
}
.fa-head {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 10px 20px 0;
  position: sticky;
  top: var(--topbar);
  z-index: 40;
}
.fa-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
}
.fa-title {
  font-size: 17px;
  font-weight: 700;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 6px;
  padding: 3px 6px;
  min-width: 120px;
  max-width: 440px;
  width: 100%;
  flex: 0 1 auto;
  font-family: inherit;
  color: var(--text);
}
.fa-title:hover {
  border-color: var(--border);
}
.fa-title:focus {
  outline: none;
  border-color: var(--focus);
  background: var(--surface);
}
.fa-save {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.fa-save.error {
  color: var(--danger);
}
.fa-tabs {
  border-bottom: 0;
  margin-top: 4px;
  overflow-x: auto;
}
.fa-body {
  flex: 1;
  min-height: 0;
}
.form-admin.full-bleed .fa-body {
  display: flex;
  height: calc(100vh - var(--topbar) - 92px);
}
@media (max-width: 720px) {
  .fa-head {
    padding: 8px 12px 0;
  }
}
</style>
