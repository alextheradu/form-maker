<script setup lang="ts">
import { PRESETS } from "#shared/theme/presets";
import type { Theme } from "#shared/theme/schema";

definePageMeta({ middleware: "auth" });
useHead({ title: "Themes" });

type Saved = { id: string; name: string; theme: Theme; source: { ai?: boolean; from?: string[]; prompt?: string; [k: string]: unknown }; createdAt: string; updatedAt: string };
const { data, pending, error, refresh } = await useFetch<Saved[]>("/api/themes", { headers: useRequestHeaders(["cookie"]) as HeadersInit });
const designerOpen = ref(false);
const { confirm } = useConfirm();

function sourceLabel(t: Saved) {
  const parts: string[] = [];
  if (t.source?.ai) parts.push("AI");
  if (Array.isArray(t.source?.from) && t.source.from.length) parts.push(t.source.from.join(", "));
  else if (t.source?.preset) parts.push(`from ${String(t.source.preset)}`);
  return parts.join(" · ") || "Custom";
}

async function remove(t: Saved) {
  if (!(await confirm({ title: `Delete “${t.name}”?`, body: "Forms already using it keep their look. This only removes it from your library.", confirm: "Delete", danger: true }))) return;
  await api(`/api/themes/${t.id}`, { method: "DELETE" });
  useToast().success("Theme deleted");
  await refresh();
}

async function onApply(theme: Theme, source: { from: string[] }) {
  await api("/api/themes", { method: "POST", body: { name: theme.name, theme, source: { ai: true, from: source.from } } });
  useToast().success(`Saved “${theme.name}” to your themes`);
  await refresh();
}

async function copyPreset(key: string, theme: Theme) {
  await api("/api/themes", { method: "POST", body: { name: `${theme.name} (copy)`, theme: { ...theme, name: `${theme.name} (copy)` }, source: { preset: key } } });
  useToast().success("Copied to your themes");
  await refresh();
}

function exportTheme(t: { name: string; theme: Theme }) {
  const blob = new Blob([JSON.stringify(t.theme, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "theme"}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const importInput = ref<HTMLInputElement | null>(null);
async function importTheme(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (!file) return;
  try {
    const theme = JSON.parse(await file.text());
    await api("/api/themes", { method: "POST", body: { theme, source: { imported: file.name } } });
    useToast().success("Theme imported");
    await refresh();
  } catch (err) {
    if (err instanceof SyntaxError) useToast().error("That file isn't a theme (JSON) file");
  }
}
</script>

<template>
  <div class="page">
    <div class="dash-head">
      <div class="stack stack-sm">
        <h1>Themes</h1>
        <p class="text-2">Looks you can reuse across forms. Apply them from a form's Design tab.</p>
      </div>
      <div class="row">
        <button class="btn" @click="importInput?.click()">Import</button>
        <input ref="importInput" type="file" accept="application/json,.json" hidden @change="importTheme" />
        <button class="btn btn-primary" @click="designerOpen = true">✦ Design a theme with AI</button>
      </div>
    </div>

    <section class="stack" style="margin-bottom: 36px">
      <h2>Your themes</h2>
      <div v-if="pending" class="theme-grid">
        <div v-for="i in 3" :key="i" class="skeleton" style="height: 230px; border-radius: 14px" />
      </div>
      <div v-else-if="error" class="card empty">
        <h3>Couldn't load your themes</h3>
        <button class="btn" style="margin-top: 10px" @click="refresh()">Try again</button>
      </div>
      <div v-else-if="!data?.length" class="card themes-empty">
        <div>
          <h3>No saved themes yet</h3>
          <p class="text-2">Point the AI designer at a GitHub repo, a website or a few screenshots and it'll build a matching theme. Or save one from any form's Design tab.</p>
        </div>
        <button class="btn btn-primary" @click="designerOpen = true">✦ Design one</button>
      </div>
      <div v-else class="theme-grid">
        <article v-for="t in data" :key="t.id" class="theme-card card">
          <DesignThemeSwatch :theme="t.theme" :title="t.name" :height="170" />
          <div class="theme-card-body">
            <div class="grow" style="min-width: 0">
              <h3 class="ellipsis">{{ t.name }}</h3>
              <p class="muted small ellipsis" :title="sourceLabel(t)">{{ sourceLabel(t) }} · {{ timeAgo(t.createdAt) }}</p>
            </div>
            <UiMenu>
              <button @click="exportTheme(t)">Download JSON</button>
              <hr />
              <button class="danger" @click="remove(t)">Delete</button>
            </UiMenu>
          </div>
        </article>
      </div>
    </section>

    <section class="stack">
      <div class="stack stack-sm">
        <h2>Built-in</h2>
        <p class="muted small">Starting points. Copy one to your library to keep a tweaked version.</p>
      </div>
      <div class="theme-grid">
        <article v-for="p in PRESETS" :key="p.key" class="theme-card card">
          <DesignThemeSwatch :theme="p.theme" :height="170" />
          <div class="theme-card-body">
            <div class="grow" style="min-width: 0">
              <h3 class="ellipsis">{{ p.theme.name }}</h3>
              <p class="muted small">{{ p.theme.layout.mode }} · {{ p.theme.typography.headingFont }}</p>
            </div>
            <UiMenu>
              <button @click="copyPreset(p.key, p.theme)">Copy to my themes</button>
              <button @click="exportTheme({ name: p.theme.name, theme: p.theme })">Download JSON</button>
            </UiMenu>
          </div>
        </article>
      </div>
    </section>

    <DesignAiDesigner v-model:open="designerOpen" apply-label="Save to my themes" :show-save="false" @apply="onApply" />
  </div>
</template>

<style>
.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}
.theme-card {
  overflow: hidden;
}
.theme-card .theme-swatch {
  border-bottom: 1px solid var(--border);
}
.theme-card-body {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 12px 14px;
}
.themes-empty {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 24px;
  justify-content: space-between;
}
.themes-empty p {
  max-width: 560px;
  margin-top: 4px;
}
.dash-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
}
@media (max-width: 720px) {
  .themes-empty {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
