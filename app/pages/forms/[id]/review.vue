<script setup lang="ts">
// Blind review (from cont.d): one response at a time, picked at random, with nothing on screen that
// says who sent it. Only scores given here count as blind.
import type { AnswerValue, FileRef, FormDefinition, ResponseStatus } from "#shared/forms/types";

type ReviewPick = {
  done: boolean;
  remaining: number;
  total: number;
  response?: { id: string; status: ResponseStatus; answers: Record<string, AnswerValue>; folded: Record<string, AnswerValue>; submittedAt: string | null };
  definition?: FormDefinition;
  files?: (FileRef & { url: string })[];
  scored?: { id: string; label: string; rubric: string | null; weight: number }[];
  myScore?: { score: number | null; parts: Record<string, number> } | null;
};

const { id, form, can } = useFormAdmin();
useHead({ title: () => `Blind review · ${form.value?.title ?? ""}` });
const includeDecided = ref(false);
const current = ref<ReviewPick | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);
const parts = ref<Record<string, number>>({});
const overall = ref(0);
const reviewed = ref(0);

async function next() {
  loading.value = true;
  error.value = null;
  try {
    const res = await api<ReviewPick>(`/api/forms/${id}/review${includeDecided.value ? "?include=decided" : ""}`, { toast: false });
    current.value = res;
    parts.value = { ...(res.myScore?.parts ?? {}) };
    overall.value = res.myScore?.score ?? 0;
    if (import.meta.client) window.scrollTo({ top: 0 });
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
onMounted(next);
watch(includeDecided, next);

const scored = computed(() => current.value?.scored ?? []);
const complete = computed(() => (scored.value.length ? scored.value.every((f) => (parts.value[f.id] ?? 0) > 0) : overall.value > 0));

// One rating at a time: each request builds on the last, so quick clicks must not race.
let queue: Promise<unknown> = Promise.resolve();
const saving = ref(0);
function rate(fieldId: string | null, value: number) {
  const r = current.value?.response;
  if (!r) return;
  if (fieldId) parts.value = { ...parts.value, [fieldId]: value };
  else overall.value = value;
  saving.value++;
  queue = queue
    .then(async () => {
      const res = await api<{ score: number; parts: Record<string, number> }>(`/api/forms/${id}/responses/${r.id}/score`, {
        method: "POST",
        body: fieldId ? { fieldId, score: value, blind: true } : { score: value, blind: true },
      });
      if (current.value?.response?.id !== r.id) return;
      if (saving.value === 1) parts.value = res.parts;
      overall.value = res.score;
    })
    .catch(() => {})
    .finally(() => saving.value--);
}
async function finish() {
  await queue;
  reviewed.value++;
  await next();
}
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  if (e.key === "Enter" && complete.value && !loading.value) finish();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div class="page page-narrow blind">
    <div class="row row-between row-wrap" style="margin-bottom: 16px">
      <div class="stack stack-sm" style="gap: 2px">
        <h1>Blind review</h1>
        <p class="muted">One at a time, picked at random, with names hidden. Scores you give here count as blind.</p>
      </div>
      <div class="row">
        <label class="check small"><input v-model="includeDecided" type="checkbox" /> Include decided</label>
        <NuxtLink :to="`/forms/${id}/responses`" class="btn btn-sm">Back to inbox</NuxtLink>
      </div>
    </div>

    <div v-if="!form?.settings.reviewable" class="card card-pad empty">
      <h3>This form doesn't take decisions</h3>
      <p>Turn on reviewing in Settings to score responses.</p>
    </div>
    <div v-else-if="!can('reviewer')" class="card card-pad empty"><h3>You need reviewer access for this</h3></div>
    <div v-else-if="error" class="card card-pad empty">
      <h3>Couldn't load the next one</h3>
      <p>{{ error }}</p>
      <button class="btn btn-sm" style="margin-top: 10px" @click="next">Try again</button>
    </div>
    <div v-else-if="loading && !current" class="card card-pad stack">
      <div class="skeleton" style="height: 18px; width: 40%" />
      <div class="skeleton" style="height: 160px" />
    </div>
    <div v-else-if="current?.done" class="card card-pad empty">
      <h3>🎉 You're all caught up</h3>
      <p>
        {{ reviewed ? `You reviewed ${reviewed} just now. ` : "" }}Nothing left for you to score blind{{ includeDecided ? "" : " among open responses" }}.
      </p>
      <div class="row" style="justify-content: center; margin-top: 12px">
        <button v-if="!includeDecided" class="btn btn-sm" @click="includeDecided = true">Include decided ones</button>
        <NuxtLink :to="`/forms/${id}/responses`" class="btn btn-sm btn-primary">Open the inbox</NuxtLink>
      </div>
    </div>
    <template v-else-if="current?.response && current.definition">
      <div class="blind-progress">
        <div class="blind-progress-bar"><span :style="{ width: `${current.total ? ((current.total - current.remaining) / current.total) * 100 : 0}%` }" /></div>
        <span class="small muted">{{ current.remaining }} left for you<span v-if="reviewed"> · {{ reviewed }} done this session</span></span>
      </div>
      <div class="card" :class="{ 'is-loading': loading }">
        <div class="blind-head row row-between">
          <span class="row"><span class="blind-anon" aria-hidden="true">?</span><strong>Someone</strong><span class="small muted">sent this {{ timeAgo(current.response.submittedAt) }}</span></span>
          <UiStatus :value="current.response.status" />
        </div>
        <div v-if="!scored.length" class="blind-overall">
          <span class="section-title">Your score</span>
          <UiStars :model-value="overall" :size="26" @update:model-value="rate(null, $event)" />
        </div>
        <div class="blind-body">
          <InboxAnswerView
            :definition="current.definition"
            :answers="current.response.answers"
            :folded="current.response.folded"
            :files="current.files ?? []"
            :scored="scored"
            :my-parts="scored.length ? parts : null"
            @rate="rate"
          />
        </div>
        <div class="blind-foot row row-between">
          <span class="small muted">
            <template v-if="scored.length">Overall {{ overall ? `${overall}★` : "–" }} · rate every scored question to finish</template>
            <template v-else>ReviewPick a score to finish</template>
          </span>
          <div class="row">
            <button class="btn btn-sm btn-ghost" :disabled="loading" @click="next">Skip</button>
            <button class="btn btn-sm btn-primary" :disabled="!complete || loading" @click="finish">Next <kbd class="kbd-on-dark">↵</kbd></button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style>
.blind .kbd-on-dark {
  background: transparent;
  color: inherit;
  border-color: rgba(255, 255, 255, 0.45);
}
.blind-progress {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.blind-progress-bar {
  flex: 1;
  height: 6px;
  border-radius: 99px;
  background: var(--surface-3);
  overflow: hidden;
}
.blind-progress-bar span {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.3s;
}
.blind .card.is-loading {
  opacity: 0.6;
  pointer-events: none;
}
.blind-head {
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}
.blind-anon {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--surface-3);
  color: var(--muted);
  font-weight: 700;
}
.blind-overall {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: #fff8e6;
  border-bottom: 1px solid var(--border);
}
.blind-body {
  padding: 8px 20px;
}
.blind-foot {
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}
</style>
