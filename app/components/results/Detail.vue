<script setup lang="ts">
import { DialogTitle } from "reka-ui";
import type { Answers, FileRef, FormDefinition, ResponseMeta, ResponseSnapshot, ResponseStatus } from "#shared/forms/types";
import { maxQuizScore } from "#shared/forms/logic";
import type { ActivityEvent } from "./Activity.vue";

type Detail = {
  response: { id: string; status: ResponseStatus; answers: Answers; snapshot: ResponseSnapshot | null; meta: ResponseMeta; score: number | null; reviewScore: number | null; starred: boolean; submittedAt: string | null; updatedAt: string; own: boolean; respondent: { verificationStatus: string | null } | null };
  definition: FormDefinition;
  files: (FileRef & { url: string })[];
  scored: { id: string; label: string; rubric: string | null; weight: number }[];
  scores: { name: string | null; score: number | null; parts: Record<string, number>; mine: boolean }[];
  events: ActivityEvent[];
  others: { id: string; status: ResponseStatus; submittedAt: string | null }[];
  canDecide: boolean;
  canEdit: boolean;
  allowSelfDecide: boolean;
  notifyDefault: boolean;
};
const props = defineProps<{ formId: string; ids: string[] }>();
const id = defineModel<string | null>("id", { required: true });
const emit = defineEmits<{ changed: [] }>();
const { can } = useFormAdmin();
const { ask } = useConfirm();
const detail = ref<Detail | null>(null);
const error = ref<string | null>(null);
const tab = ref("answers");
const editing = ref(false);
const editor = ref<{ dirty: boolean } | null>(null);

async function load() {
  if (!id.value) return;
  error.value = null;
  const wanted = id.value;
  try {
    const res = await api<Detail>(`/api/forms/${props.formId}/responses/${wanted}`, { toast: false });
    if (id.value === wanted) detail.value = res;
  } catch (e) {
    error.value = (e as Error).message;
  }
}
watch(id, () => ((detail.value = null), (tab.value = "answers"), (editing.value = false), load()), { immediate: true });
watch(tab, () => (editing.value = false));
/** Closing or moving on with changes that aren't saved asks first. */
async function leave(to: string | null) {
  if (editing.value && editor.value?.dirty && !(await ask({ title: "Discard your changes?", body: "The answers go back to how they were.", confirm: "Discard", danger: true }))) return;
  id.value = to;
}
function changed() {
  load();
  emit("changed");
}

const r = computed(() => detail.value?.response);
const name = computed(() => r.value?.snapshot?.name || r.value?.snapshot?.email || "Anonymous");
const index = computed(() => props.ids.indexOf(id.value ?? ""));
const go = (by: number) => props.ids[index.value + by] && leave(props.ids[index.value + by]!);
const mayEdit = computed(() => !!detail.value?.canEdit && r.value!.status !== "draft");
const mayJudge = computed(() => !!detail.value?.canDecide && !["draft", "withdrawn"].includes(r.value!.status) && (!r.value!.own || detail.value.allowSelfDecide));
const whyNot = computed(() => {
  if (!detail.value?.canDecide || mayJudge.value) return null;
  if (r.value!.status === "draft") return "They're still filling this in. You can score it once it's sent.";
  if (r.value!.status === "withdrawn") return "They took this back, so it can't be scored.";
  return "This is your own response, so someone else has to score and decide it. To try it yourself, turn on \"Let reviewers decide their own response\" in Settings, under Reviewing.";
});
const mine = computed(() => detail.value?.scores.find((s) => s.mine));
const others = computed(() => detail.value?.scores.filter((s) => !s.mine) ?? []);
const otherParts = computed(() => {
  const out: Record<string, number[]> = {};
  for (const s of others.value) for (const [k, v] of Object.entries(s.parts)) (out[k] ??= []).push(v);
  return out;
});
const facts = computed(() => {
  const m = r.value?.meta;
  return [
    ["Email", r.value?.snapshot?.email],
    ["Slack ID", r.value?.snapshot?.slackId],
    ["Verification", r.value?.respondent?.verificationStatus?.replace(/_/g, " ")],
    ["Quiz score", detail.value && maxQuizScore(detail.value.definition) ? `${r.value!.score ?? 0} of ${maxQuizScore(detail.value.definition)}` : null],
    // Always there, so the first score doesn't push the stars out from under the mouse.
    ["Review score", r.value?.reviewScore ? `${r.value.reviewScore.toFixed(1)} of 5` : detail.value?.canDecide && r.value?.status !== "draft" ? "Not scored yet" : null],
    ["Time taken", fmtDuration(m?.duration)],
    ...Object.entries(m?.variables ?? {}).map(([k, v]) => [k, String(v)]),
    ...Object.entries(m?.url ?? {}).map(([k, v]) => [`?${k}`, v]),
  ].filter((x): x is [string, string] => !!x[1]);
});

// Ratings build on each other on the server, so they're sent one after another.
let queue: Promise<unknown> = Promise.resolve();
function rate(fieldId: string | null, score: number) {
  const target = id.value;
  const list = detail.value!.scores;
  if (!mine.value) list.push({ name: null, score: null, parts: {}, mine: true });
  if (fieldId) mine.value!.parts = { ...mine.value!.parts, [fieldId]: score };
  else mine.value!.score = score;
  queue = queue
    .then(() => api(`/api/forms/${props.formId}/responses/${target}/score`, { method: "POST", body: fieldId ? { fieldId, score } : { score } }))
    .then(changed, load);
}
async function star() {
  r.value!.starred = !r.value!.starred;
  await api(`/api/forms/${props.formId}/responses/${r.value!.id}`, { method: "PATCH", body: { starred: r.value!.starred } });
  emit("changed");
}
async function claim() {
  await api(`/api/forms/${props.formId}/responses/${id.value}/claim`, { method: "POST" });
  changed();
}
async function remove() {
  if (!(await ask({ title: "Delete this response?", body: "The answers and uploads are deleted for good.", confirm: "Delete", danger: true }))) return;
  await api(`/api/forms/${props.formId}/responses/${id.value}`, { method: "DELETE" });
  notifySuccess("Deleted");
  id.value = null;
  emit("changed");
}
const menu = computed(() => [
  [
    ...(mayEdit.value ? [{ label: "Edit answers", icon: "i-lucide-pencil", onSelect: () => ((tab.value = "answers"), nextTick(() => (editing.value = true))) }] : []),
    { label: "Copy link", icon: "i-lucide-link", onSelect: () => copyText(`${location.origin}/forms/${props.formId}/results?r=${id.value}`, "Link copied") },
    { label: "Download PDF", icon: "i-lucide-download", to: `/api/forms/${props.formId}/responses/${id.value}/pdf`, external: true, target: "_blank" },
    ...(mayJudge.value && r.value?.status === "submitted" ? [{ label: "Mark as in review", icon: "i-lucide-eye", onSelect: claim }] : []),
  ],
  detail.value?.canEdit ? [{ label: "Delete", icon: "i-lucide-trash-2", color: "error" as const, onSelect: remove }] : [],
]);
</script>

<template>
  <USlideover :open="!!id" :title="name" :close="false" :ui="{ content: 'max-w-xl', header: 'px-5 min-h-14 py-0', body: 'p-0 sm:p-0', title: 'truncate' }" @update:open="!$event && leave(null)">
    <template #header>
      <div class="flex w-full items-center gap-1">
        <DialogTitle class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ name }}</DialogTitle>
        <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-up" aria-label="Previous response" :disabled="index <= 0" @click="go(-1)" />
        <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-down" aria-label="Next response" :disabled="index === -1 || index >= ids.length - 1" @click="go(1)" />
        <UButton v-if="can('reviewer') && r" color="neutral" variant="ghost" icon="i-lucide-star" :class="r.starred && 'text-warning'" :aria-pressed="r.starred" aria-label="Star" @click="star" />
        <UDropdownMenu :items="menu" :content="{ align: 'end' }"><UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="More" /></UDropdownMenu>
        <UButton color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Close" @click="leave(null)" />
      </div>
    </template>
    <template #body>
      <UEmpty v-if="error" icon="i-lucide-circle-alert" title="Couldn't load this response" :description="error" :actions="[{ label: 'Try again', onClick: () => void load() }]" />
      <div v-else-if="!detail || !r" class="grid gap-3 p-5"><USkeleton v-for="i in 6" :key="i" class="h-10" /></div>
      <template v-else>
        <div class="grid gap-4 border-b border-default p-5">
          <p class="flex items-center gap-2 text-sm text-muted"><ResultsStatus v-if="detail.canDecide || r.status === 'draft'" :value="r.status" />{{ r.submittedAt ? fmtDateTime(r.submittedAt) : `Last edited ${timeAgo(r.updatedAt)}` }}</p>
          <dl v-if="facts.length" class="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3"><div v-for="[k, v] in facts" :key="k" class="min-w-0"><dt class="text-xs text-muted">{{ k }}</dt><dd class="truncate" :title="v">{{ v }}</dd></div></dl>
          <ResultsDecision v-if="mayJudge" :form-id="formId" :response-id="r.id" :status="r.status" :notify-default="detail.notifyDefault" @decided="changed" />
          <p v-else-if="whyNot" class="text-sm text-muted">{{ whyNot }}</p>
          <div v-if="detail.canDecide && !detail.scored.length && (mayJudge || others.length)" class="flex items-center gap-3 text-sm"><ResultsStars :model-value="mine?.score" label="Your score" :readonly="!mayJudge" @update:model-value="rate(null, $event ?? 0)" /><span v-if="others.length" class="text-muted">Others: {{ others.map((s) => `${s.name ?? "Someone"} ${s.score}`).join(", ") }}</span></div>
        </div>
        <UTabs v-model="tab" variant="link" color="neutral" size="sm" :content="false" :items="[{ label: 'Answers', value: 'answers' }, { label: 'Activity', value: 'activity', badge: detail.events.length || undefined }]" :ui="{ list: 'px-4' }" />
        <div class="p-5">
          <ResultsEdit v-if="editing" ref="editor" :key="r.id" :form-id="formId" :response-id="r.id" :definition="detail.definition" :answers="r.answers" @cancel="editing = false" @saved="((editing = false), changed())" />
          <div v-else-if="tab === 'answers' && mayEdit" class="-mt-1 mb-3 flex justify-end"><UButton size="sm" color="neutral" variant="outline" icon="i-lucide-pencil" label="Edit answers" @click="editing = true" /></div>
          <ResultsAnswers v-if="tab === 'answers' && !editing" :definition="detail.definition" :answers="r.answers" :files="detail.files" :scored="detail.canDecide ? detail.scored : []" :parts="mine?.parts" :other-parts="otherParts" :can-rate="mayJudge" @rate="rate" />
          <ResultsActivity v-else-if="tab === 'activity'" :events="detail.events" :form-id="formId" :response-id="r.id" :can-comment="can('reviewer')" @added="load" />
          <div v-if="tab === 'answers' && !editing && detail.others.length" class="mt-8 border-t border-default pt-4">
            <h3 class="mb-2 text-xs text-muted">Also from {{ name }}</h3>
            <button v-for="o in detail.others" :key="o.id" type="button" class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-elevated cursor-pointer" @click="leave(o.id)">{{ fmtDateTime(o.submittedAt) }}<ResultsStatus :value="o.status" /></button>
          </div>
        </div>
      </template>
    </template>
  </USlideover>
</template>
