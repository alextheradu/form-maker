<script setup lang="ts">
// Blind review: one response at a time, picked at random, with nothing that says who sent it.
import type { Answers, FileRef, FormDefinition } from "#shared/forms/types";

type Pick = {
  done: boolean;
  remaining: number;
  total: number;
  response?: { id: string; answers: Answers; folded: Answers };
  definition?: FormDefinition;
  files?: (FileRef & { url: string })[];
  scored?: { id: string; label: string; rubric: string | null; weight: number }[];
  myScore?: { score: number | null; parts: Record<string, number> } | null;
};
const { id, can } = useFormAdmin();
if (!can("reviewer")) await navigateTo(`/forms/${id}/results`, { replace: true });
const decided = ref(false);
const current = ref<Pick | null>(null);
const error = ref<string | null>(null);
const loading = ref(false);
const parts = ref<Record<string, number>>({});
const overall = ref(0);

async function next() {
  loading.value = true;
  error.value = null;
  try {
    const res = await api<Pick>(`/api/forms/${id}/review${decided.value ? "?include=decided" : ""}`, { toast: false });
    current.value = res;
    parts.value = { ...res.myScore?.parts };
    overall.value = res.myScore?.score ?? 0;
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
onMounted(next);
watch(decided, next);
const complete = computed(() => (current.value?.scored?.length ? current.value.scored.every((f) => parts.value[f.id]) : overall.value > 0));

// Ratings build on each other on the server, so they're sent one after another.
let queue: Promise<unknown> = Promise.resolve();
function rate(fieldId: string | null, score: number) {
  const rid = current.value!.response!.id;
  if (fieldId) parts.value = { ...parts.value, [fieldId]: score };
  else overall.value = score;
  queue = queue.then(() => api(`/api/forms/${id}/responses/${rid}/score`, { method: "POST", body: { ...(fieldId ? { fieldId } : {}), score, blind: true } })).catch(() => {});
}
async function finish() {
  loading.value = true;
  await queue;
  await next();
}
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto max-w-2xl px-6 py-8">
      <header class="mb-6 flex items-center gap-4">
        <div class="flex-1">
          <h1 class="text-lg font-semibold text-highlighted">Blind review</h1>
          <p class="text-sm text-muted">{{ current && !current.done ? `${current.remaining} left for you` : "Names are hidden, and the order is random." }}</p>
        </div>
        <UCheckbox v-model="decided" label="Include decided" />
        <UButton color="neutral" variant="outline" label="Back to results" :to="`/forms/${id}/results`" />
      </header>
      <UEmpty v-if="error" icon="i-lucide-circle-alert" title="Couldn't load the next response" :description="error" :actions="[{ label: 'Try again', onClick: () => void next() }]" />
      <div v-else-if="!current" class="grid gap-3"><USkeleton v-for="i in 5" :key="i" class="h-12" /></div>
      <UEmpty v-else-if="current.done" icon="i-lucide-circle-check" title="All done" description="There's nothing left for you to score with names hidden." />
      <article v-else :key="current.response!.id" class="rounded-lg border border-default bg-default">
        <div class="p-6"><ResultsAnswers :definition="current.definition!" :answers="current.response!.answers" :folded="current.response!.folded" :files="current.files ?? []" :scored="current.scored" :parts="parts" can-rate @rate="rate" /></div>
        <footer class="sticky bottom-0 flex items-center justify-between rounded-b-lg border-t border-default bg-default px-6 py-3">
          <span v-if="current.scored?.length" class="text-sm text-muted">{{ complete ? "Every scored question is rated" : "Rate each scored question" }}</span>
          <ResultsStars v-else :model-value="overall" label="Your score" size="lg" @update:model-value="rate(null, $event ?? 0)" />
          <div class="flex gap-2"><UButton color="neutral" variant="ghost" label="Skip" :disabled="loading" @click="finish" /><UButton label="Next" trailing-icon="i-lucide-arrow-right" :disabled="!complete" :loading="loading" @click="finish" /></div>
        </footer>
      </article>
    </div>
  </div>
</template>
