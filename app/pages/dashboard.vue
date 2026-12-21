<script setup lang="ts">
import { TEMPLATES } from "#shared/forms/templates";
import { PRESETS } from "#shared/theme/presets";

definePageMeta({ middleware: "auth" });
useHead({ title: "Forms" });

type FormRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  state: string;
  role: "owner" | "editor" | "reviewer" | "viewer";
  mine: boolean;
  published: boolean;
  dirty: boolean;
  reviewable: boolean;
  responses: number;
  newResponses: number;
  updatedAt: string;
  createdAt: string;
  swatch: { bg: string[]; primary: string; card: string; text: string; font: string; image: string };
};

const { me } = useMe();
const { meta, load: loadMeta } = useMeta();
await loadMeta().catch(() => null);
const { data, pending, error, refresh } = await useFetch<{ canCreate: boolean; forms: FormRow[] }>("/api/forms", { headers: useRequestHeaders(["cookie"]) as HeadersInit });

const q = ref("");
const filter = ref<"all" | "live" | "drafts" | "archived" | "shared">("all");
const filters = computed(() => {
  const forms = data.value?.forms ?? [];
  return [
    { value: "all" as const, label: `All ${forms.filter((f) => f.status !== "archived").length}` },
    { value: "live" as const, label: "Live" },
    { value: "drafts" as const, label: "Drafts" },
    { value: "shared" as const, label: "Shared with me" },
    { value: "archived" as const, label: "Archived" },
  ];
});
const shown = computed(() => {
  const term = q.value.trim().toLowerCase();
  return (data.value?.forms ?? []).filter((f) => {
    if (term && !f.title.toLowerCase().includes(term) && !f.slug.includes(term)) return false;
    switch (filter.value) {
      case "live":
        return f.published && f.state === "open";
      case "drafts":
        return !f.published && f.status !== "archived";
      case "archived":
        return f.status === "archived";
      case "shared":
        return !f.mine && f.status !== "archived";
      default:
        return f.status !== "archived";
    }
  });
});
const totals = computed(() => {
  const forms = (data.value?.forms ?? []).filter((f) => f.status !== "archived");
  return { forms: forms.length, live: forms.filter((f) => f.published && f.state === "open").length, waiting: forms.reduce((a, f) => a + f.newResponses, 0) };
});

function swatchBg(s: FormRow["swatch"]) {
  if (s.image) return { backgroundImage: `url("${s.image}")`, backgroundSize: "cover", backgroundPosition: "center", backgroundColor: s.bg[0] };
  if (s.bg.length > 1) return { backgroundImage: `linear-gradient(135deg, ${s.bg.join(", ")})` };
  return { background: s.bg[0] ?? "#f4f4f6" };
}
function stateLabel(f: FormRow) {
  if (f.status === "archived") return undefined;
  if (!f.published) return "Draft";
  return undefined;
}
function stateValue(f: FormRow) {
  if (f.status === "archived") return "archived";
  if (!f.published) return "draft";
  return f.state;
}
const ROLE_LABEL: Record<string, string> = { editor: "Editor", reviewer: "Reviewer", viewer: "Viewer", owner: "Owner" };

// ---------- actions ----------
const { confirm } = useConfirm();
async function duplicate(f: FormRow) {
  const res = await api<{ id: string }>(`/api/forms/${f.id}/duplicate`, { method: "POST" });
  useToast().success("Made a copy");
  await refresh();
  return res;
}
async function remove(f: FormRow) {
  const hasResponses = f.responses > 0;
  const ok = await confirm({
    title: hasResponses ? `Archive “${f.title}”?` : `Delete “${f.title}”?`,
    body: hasResponses
      ? `It has ${f.responses} response${f.responses === 1 ? "" : "s"}, so it'll be archived instead of deleted: closed to new responses, hidden from your list, and every response kept.`
      : "Nobody has answered it yet, so it'll be deleted for good.",
    confirm: hasResponses ? "Archive" : "Delete",
    danger: true,
  });
  if (!ok) return;
  const res = await api<{ archived?: boolean; deleted?: boolean }>(`/api/forms/${f.id}`, { method: "DELETE" });
  useToast().success(res.archived ? "Archived. Find it under Archived." : "Deleted");
  await refresh();
}
async function deleteForever(f: FormRow) {
  const typed = await confirm({
    title: `Delete “${f.title}” for good?`,
    body: `This deletes the form, all ${f.responses} responses and their uploads. It can't be undone.`,
    confirm: "Delete forever",
    danger: true,
    input: { label: `Type the form's link (${f.slug}) to confirm`, placeholder: f.slug },
  });
  if (typed === null) return;
  if (typed !== f.slug) {
    useToast().error("That didn't match, so nothing was deleted");
    return;
  }
  await api(`/api/forms/${f.id}?force=1`, { method: "DELETE" });
  useToast().success("Deleted");
  await refresh();
}
async function unarchive(f: FormRow) {
  await api(`/api/forms/${f.id}/status`, { method: "POST", body: { status: "closed" } });
  useToast().success("Restored. It's closed; reopen it when you're ready.");
  await refresh();
}
const origin = computed(() => (import.meta.client ? window.location.origin : ""));

// ---------- new form ----------
const creating = ref(false);
const newOpen = ref(false);
const mode = ref<"template" | "ai">("template");
const preset = ref<string>("default");
const aiPrompt = ref("");
const aiBusy = ref(false);
const aiError = ref<string | null>(null);
const aiStep = ref(0);
const AI_STEPS = ["Reading your description…", "Planning the questions…", "Writing pages and options…", "Adding the thank-you screen…", "Setting it up…"];
const route = useRoute();
if (route.query.new === "1") newOpen.value = true;

async function create(template: string) {
  if (creating.value) return;
  creating.value = true;
  try {
    const res = await api<{ id: string }>("/api/forms", { method: "POST", body: { template, themePreset: preset.value } });
    newOpen.value = false;
    await navigateTo(`/forms/${res.id}/edit`);
  } finally {
    creating.value = false;
  }
}
async function createWithAi() {
  if (!aiPrompt.value.trim() || aiBusy.value) return;
  aiBusy.value = true;
  aiError.value = null;
  aiStep.value = 0;
  const t = setInterval(() => aiStep.value < AI_STEPS.length - 1 && aiStep.value++, 8000);
  try {
    const theme = PRESETS.find((p) => p.key === preset.value)?.theme;
    const res = await api<{ id: string }>("/api/ai/form", { method: "POST", toast: false, body: { prompt: aiPrompt.value.trim(), theme } });
    newOpen.value = false;
    await navigateTo(`/forms/${res.id}/edit`);
  } catch (e) {
    aiError.value = (e as Error).message;
  } finally {
    clearInterval(t);
    aiBusy.value = false;
  }
}
const AI_IDEAS = [
  "Application for our summer hackathon: name, age, school, a project they're proud of, team or solo, t-shirt size, dietary needs",
  "YSWS submission for a keyboard-building program: repo, photos of the build, hours spent, shipping address",
  "Club meeting feedback survey with an NPS question and what to do next week",
];
</script>

<template>
  <div class="page">
    <div class="dash-head">
      <div class="stack stack-sm">
        <h1>Forms</h1>
        <p class="text-2">
          <template v-if="me?.user?.name">Hey {{ me.user.name.split(" ")[0] }}! </template>
          <template v-if="totals.forms">{{ totals.live }} live of {{ totals.forms }}<template v-if="totals.waiting"> · <strong>{{ totals.waiting }} new responses</strong> waiting</template></template>
          <template v-else>Build your first form below.</template>
        </p>
      </div>
      <button v-if="data?.canCreate" class="btn btn-primary" @click="newOpen = true">＋ New form</button>
    </div>

    <div class="dash-tools">
      <UiSeg v-model="filter" :options="filters" />
      <div class="grow" />
      <input v-model="q" class="input dash-search" type="search" placeholder="Search forms" aria-label="Search forms" />
    </div>

    <div v-if="pending" class="form-grid">
      <div v-for="i in 6" :key="i" class="skeleton" style="height: 236px; border-radius: 14px" />
    </div>
    <div v-else-if="error" class="card empty">
      <h3>Couldn't load your forms</h3>
      <p>{{ errorMessage(error) }}</p>
      <button class="btn" style="margin-top: 10px" @click="refresh()">Try again</button>
    </div>
    <div v-else-if="!data?.forms.length" class="card dash-empty">
      <div class="dash-empty-art" aria-hidden="true">
        <span /><span /><span />
      </div>
      <h2>Make your first form</h2>
      <p class="text-2">Start from a template, describe it to the AI, or build it from scratch. Every feature is free: logic, calculations, uploads, reviewing, custom designs.</p>
      <button v-if="data?.canCreate" class="btn btn-primary btn-lg" @click="newOpen = true">＋ New form</button>
      <p v-else class="muted">You can't create forms on this instance. Ask an admin to add you. Forms people share with you will show up here.</p>
    </div>
    <div v-else-if="!shown.length" class="card empty">
      <h3>No forms match</h3>
      <p>Try a different search or filter.</p>
    </div>
    <div v-else class="form-grid">
      <article v-for="f in shown" :key="f.id" class="form-card card">
        <NuxtLink :to="`/forms/${f.id}`" class="form-card-link" :aria-label="`Open ${f.title}`" />
        <div class="form-card-art" :style="swatchBg(f.swatch)">
          <div class="form-card-mini" :style="{ background: f.swatch.card, color: f.swatch.text, backdropFilter: f.swatch.card.startsWith('color-mix') ? 'blur(8px)' : undefined }">
            <div class="mini-title" :style="{ fontFamily: `'${f.swatch.font}', system-ui, sans-serif` }">{{ f.title }}</div>
            <div class="mini-line" />
            <div class="mini-line short" />
            <div class="mini-btn" :style="{ background: f.swatch.primary }" />
          </div>
          <span v-if="f.newResponses" class="form-card-new">{{ f.newResponses }} new</span>
        </div>
        <div class="form-card-body">
          <div class="row" style="align-items: flex-start">
            <h3 class="grow form-card-title">{{ f.title }}</h3>
            <UiMenu class="form-card-menu">
              <NuxtLink :to="`/forms/${f.id}`">Open</NuxtLink>
              <a :href="`/f/${f.slug}?preview=1`" target="_blank">Preview</a>
              <button v-if="f.published" @click="copyText(`${origin}/f/${f.slug}`, 'Link copied')">Copy link</button>
              <template v-if="f.role === 'owner' || f.role === 'editor'">
                <button v-if="data.canCreate" @click="duplicate(f)">Duplicate</button>
                <hr />
                <button v-if="f.status === 'archived'" @click="unarchive(f)">Restore</button>
                <button v-if="f.status !== 'archived'" class="danger" @click="remove(f)">{{ f.responses ? "Archive" : "Delete" }}</button>
                <button v-if="f.status === 'archived' && f.role === 'owner'" class="danger" @click="deleteForever(f)">Delete forever</button>
              </template>
            </UiMenu>
          </div>
          <div class="row row-wrap" style="gap: 6px">
            <UiStatus :value="stateValue(f)" :label="stateLabel(f)" />
            <span v-if="f.dirty && f.published" class="badge tone-yellow" title="Edits that aren't live yet">Unpublished edits</span>
            <span v-if="!f.mine" class="badge tone-purple">{{ ROLE_LABEL[f.role] }}</span>
          </div>
          <div class="muted small row" style="gap: 6px">
            <span>{{ f.responses }} response{{ f.responses === 1 ? "" : "s" }}</span>
            <span aria-hidden="true">·</span>
            <span :title="fmtDateTime(f.updatedAt)">edited {{ timeAgo(f.updatedAt) }}</span>
          </div>
        </div>
      </article>
    </div>

    <!-- New form -->
    <UiModal v-model:open="newOpen" title="New form" :width="780" :dismissable="!aiBusy">
      <div v-if="!data?.canCreate" class="empty">
        <h3>You can't create forms here</h3>
        <p>This instance only lets certain people make forms. Ask an admin to add you to ALLOWED_CREATORS.</p>
      </div>
      <div v-else-if="aiBusy" class="ai-busy" aria-live="polite">
        <div class="ai-orb" aria-hidden="true"><span /><span /><span /></div>
        <h3>{{ AI_STEPS[aiStep] }}</h3>
        <p class="muted small">Writing a whole form takes about 30–60 seconds.</p>
      </div>
      <div v-else class="stack stack-lg">
        <div class="seg" role="group" aria-label="How to start" style="align-self: flex-start">
          <button :aria-pressed="mode === 'template'" @click="mode = 'template'">Templates</button>
          <button :aria-pressed="mode === 'ai'" @click="mode = 'ai'">✦ Describe it</button>
        </div>

        <div v-if="mode === 'template'" class="tpl-grid">
          <button v-for="t in TEMPLATES" :key="t.key" class="tpl" :disabled="creating" @click="create(t.key)">
            <span class="tpl-icon" :data-key="t.key" aria-hidden="true">{{ { blank: "＋", ysws: "🚢", application: "📝", signup: "📅", survey: "💬", contact: "✉️", quiz: "🧠", order: "🛒" }[t.key] }}</span>
            <strong>{{ t.label }}</strong>
            <span class="muted small">{{ t.hint }}</span>
          </button>
        </div>

        <div v-else class="stack">
          <template v-if="meta?.ai">
            <div class="field">
              <label for="ai-form">What's the form for?</label>
              <textarea id="ai-form" v-model="aiPrompt" class="textarea" rows="4" maxlength="8000" placeholder="Who fills it in, what you need to know, anything special (file uploads, a deadline, reviewing applications)…" @keydown.meta.enter="createWithAi" @keydown.ctrl.enter="createWithAi" />
            </div>
            <div class="stack stack-sm">
              <span class="section-title">Ideas</span>
              <button v-for="idea in AI_IDEAS" :key="idea" class="chip" style="text-align: left; border-radius: 8px; padding: 6px 10px" @click="aiPrompt = idea">{{ idea }}</button>
            </div>
            <p v-if="aiError" class="ai-error" role="alert">{{ aiError }}</p>
          </template>
          <div v-else class="ai-off">
            <div class="ai-off-icon">✦</div>
            <h3>AI isn't set up on this instance</h3>
            <p class="text-2">Set <code>ANTHROPIC_API_KEY</code> to let people describe a form and get it written for them. Templates work without it.</p>
          </div>
        </div>

        <div class="stack stack-sm">
          <span class="section-title">Start with a look (you can change everything later)</span>
          <div class="preset-row">
            <button v-for="p in PRESETS" :key="p.key" class="preset" :aria-pressed="preset === p.key" :title="p.theme.name" @click="preset = p.key">
              <DesignThemeSwatch :theme="p.theme" :height="74" :title="p.theme.name" />
              <span class="small">{{ p.theme.name }}</span>
            </button>
          </div>
        </div>
      </div>
      <template v-if="data?.canCreate && !aiBusy && mode === 'ai' && meta?.ai" #footer>
        <button class="btn" @click="newOpen = false">Cancel</button>
        <button class="btn btn-primary" :disabled="!aiPrompt.trim()" @click="createWithAi">✦ Write my form</button>
      </template>
    </UiModal>
  </div>
</template>

<style>
.dash-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.dash-tools {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.dash-search {
  width: 240px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}
.form-card {
  position: relative;
  overflow: hidden;
  transition:
    transform 0.15s,
    box-shadow 0.15s;
}
.form-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow);
}
.form-card-link {
  position: absolute;
  inset: 0;
  z-index: 1;
}
.form-card-menu {
  position: relative;
  z-index: 2;
}
.form-card-art {
  position: relative;
  height: 132px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  border-bottom: 1px solid var(--border);
  overflow: hidden;
}
.form-card-mini {
  width: 64%;
  height: 100px;
  border-radius: 10px 10px 0 0;
  padding: 12px 14px;
  box-shadow: 0 6px 20px -8px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  gap: 6px;
  transform: translateY(8px);
  transition: transform 0.2s;
}
.form-card:hover .form-card-mini {
  transform: translateY(2px);
}
.mini-title {
  font-weight: 700;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mini-line {
  height: 7px;
  border-radius: 4px;
  background: currentColor;
  opacity: 0.12;
}
.mini-line.short {
  width: 60%;
}
.mini-btn {
  width: 44px;
  height: 12px;
  border-radius: 4px;
  margin-top: 2px;
}
.form-card-new {
  position: absolute;
  top: 10px;
  right: 10px;
  background: var(--accent);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 99px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
}
.form-card-body {
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.form-card-title {
  font-size: 15px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.dash-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 56px 24px;
}
.dash-empty p {
  max-width: 460px;
}
.dash-empty-art {
  position: relative;
  width: 120px;
  height: 80px;
  margin-bottom: 8px;
}
.dash-empty-art span {
  position: absolute;
  width: 70px;
  height: 80px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}
.dash-empty-art span:nth-child(1) {
  left: 0;
  transform: rotate(-10deg);
  background: #ffe1e6;
}
.dash-empty-art span:nth-child(2) {
  left: 25px;
  z-index: 1;
}
.dash-empty-art span:nth-child(3) {
  left: 50px;
  transform: rotate(10deg);
  background: #ffe9d6;
}
.tpl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
  gap: 10px;
}
.tpl {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  text-align: left;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
  transition:
    border-color 0.12s,
    box-shadow 0.12s,
    transform 0.12s;
}
.tpl:hover {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  transform: translateY(-1px);
}
.tpl:disabled {
  opacity: 0.6;
  cursor: wait;
}
.tpl-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-size: 17px;
  background: var(--surface-2);
  margin-bottom: 4px;
}
.preset-row {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 2px 2px 6px;
}
.preset {
  flex: 0 0 116px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  text-align: left;
}
.preset .theme-swatch {
  border-radius: 9px;
  border: 1px solid var(--border);
  outline: 2px solid transparent;
  outline-offset: 1px;
}
.preset[aria-pressed="true"] .theme-swatch {
  outline-color: var(--accent);
}
@media (max-width: 720px) {
  .dash-search {
    width: 100%;
  }
}

/* Shared with the AI designer (its styles only load with it). */
.chip {
  border: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 99px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
  color: var(--text-2);
}
.chip:hover {
  background: var(--surface-3);
  color: var(--text);
}
.ai-busy {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 24px 0 8px;
}
.ai-orb {
  position: relative;
  width: 72px;
  height: 72px;
  margin-bottom: 8px;
}
.ai-orb span {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  mix-blend-mode: multiply;
  filter: blur(2px);
  animation: ai-orb 2.4s ease-in-out infinite;
}
.ai-orb span:nth-child(1) {
  background: var(--red);
}
.ai-orb span:nth-child(2) {
  background: var(--orange);
  animation-delay: -0.8s;
}
.ai-orb span:nth-child(3) {
  background: var(--purple);
  animation-delay: -1.6s;
}
@keyframes ai-orb {
  0%,
  100% {
    transform: translate(0, 0) scale(0.7);
  }
  33% {
    transform: translate(10px, -6px) scale(0.85);
  }
  66% {
    transform: translate(-8px, 8px) scale(0.75);
  }
}
.ai-error {
  padding: 10px 12px;
  border-radius: 8px;
  background: #fdecef;
  color: #b4213a;
  font-size: 13px;
}
.ai-off {
  text-align: center;
  padding: 16px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.ai-off-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: #fff;
  background: linear-gradient(135deg, var(--purple), var(--red));
}
</style>
