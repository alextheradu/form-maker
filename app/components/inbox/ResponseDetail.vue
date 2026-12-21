<script setup lang="ts">
import type { AnswerValue, FileRef, FormDefinition, ResponseMeta, ResponseSnapshot, ResponseStatus } from "#shared/forms/types";
import { maxQuizScore } from "#shared/forms/logic";

type Detail = {
  response: {
    id: string;
    status: ResponseStatus;
    answers: Record<string, AnswerValue>;
    snapshot: ResponseSnapshot | null;
    meta: ResponseMeta;
    score: number | null;
    reviewScore: number | null;
    starred: boolean;
    decisionNote: string | null;
    decidedAt: string | null;
    submittedAt: string | null;
    createdAt: string;
    updatedAt: string;
    version: number | null;
    own: boolean;
    assignee: { id: string; name: string | null } | null;
    respondent: { verificationStatus: string | null; yswsEligible: boolean | null; slackId: string | null } | null;
  };
  definition: FormDefinition;
  files: (FileRef & { url: string })[];
  identifying: string[];
  scored: { id: string; label: string; rubric: string | null; weight: number }[];
  scores: { actorId: string; name: string | null; score: number | null; parts: Record<string, number>; blind: boolean; at: string; mine: boolean }[];
  events: { id: string; kind: string; body: string | null; meta: Record<string, unknown>; createdAt: string; actor: { id: string; name: string | null; slackId: string | null; me: boolean } | null }[];
  others: { id: string; status: ResponseStatus; submittedAt: string | null }[];
  canDecide: boolean;
  canEdit: boolean;
  allowSelfDecide: boolean;
  notifyDefault: boolean;
};
type RowPatch = { status?: ResponseStatus; starred?: boolean; reviewScore?: number | null; myScore?: number | null; reviewers?: number };

const props = defineProps<{ formId: string; responseId: string; reviewable: boolean }>();
const emit = defineEmits<{ changed: [patch: RowPatch]; deleted: []; close: []; open: [id: string] }>();

const detail = ref<Detail | null>(null);
const error = ref<string | null>(null);
const loading = ref(false);
const decisionBar = ref<{ open: (d: "accepted" | "needs_info" | "rejected") => void; close: () => void; isOpen: () => boolean } | null>(null);
const { confirm } = useConfirm();
const toast = useToast();

async function load() {
  loading.value = true;
  error.value = null;
  try {
    detail.value = await api<Detail>(`/api/forms/${props.formId}/responses/${props.responseId}`, { toast: false });
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
watch(() => props.responseId, load, { immediate: true });

const r = computed(() => detail.value?.response);
const quizMax = computed(() => (detail.value ? maxQuizScore(detail.value.definition) : 0));
const mine = computed(() => detail.value?.scores.find((s) => s.mine) ?? null);
const others = computed(() => detail.value?.scores.filter((s) => !s.mine) ?? []);
const otherParts = computed(() => {
  const out: Record<string, number[]> = {};
  for (const s of others.value) for (const [k, v] of Object.entries(s.parts)) (out[k] ??= []).push(v);
  return out;
});
const locked = computed(() => {
  if (!r.value) return null;
  if (r.value.status === "withdrawn") return "They withdrew this response.";
  if (r.value.status === "draft") return "Not sent yet.";
  if (r.value.own && !detail.value?.allowSelfDecide) return "This is your own response.";
  return null;
});
const scoreLocked = computed(() => !detail.value?.canDecide || (!!r.value?.own && !detail.value?.allowSelfDecide) || r.value?.status === "draft");
const name = computed(() => r.value?.snapshot?.name || r.value?.snapshot?.email || "Anonymous");
const duration = computed(() => {
  const s = r.value?.meta.duration;
  if (!s) return null;
  return s < 90 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`;
});
const urlParams = computed(() => Object.entries(r.value?.meta.url ?? {}));
const variables = computed(() => Object.entries(r.value?.meta.variables ?? {}));

function addEvent(e: Detail["events"][number]) {
  detail.value?.events.push(e);
}

// One rating at a time: each request builds on the last, so quick clicks must not race.
let queue: Promise<unknown> = Promise.resolve();
function rate(fieldId: string | null, value: number) {
  if (!detail.value || !r.value) return;
  const rid = r.value.id;
  const mineNow = detail.value.scores.find((s) => s.mine);
  if (mineNow) {
    if (fieldId) mineNow.parts = { ...mineNow.parts, [fieldId]: value };
    else mineNow.score = value;
  } else {
    detail.value.scores.push({ actorId: "me", name: "You", score: fieldId ? null : value, parts: fieldId ? { [fieldId]: value } : {}, blind: false, at: new Date().toISOString(), mine: true });
  }
  queue = queue
    .then(async () => {
      const res = await api<{ score: number; parts: Record<string, number>; reviewScore: number | null }>(`/api/forms/${props.formId}/responses/${rid}/score`, {
        method: "POST",
        body: fieldId ? { fieldId, score: value } : { score: value },
      });
      if (!detail.value || !r.value || r.value.id !== rid) return;
      const mine = detail.value.scores.find((s) => s.mine);
      if (mine) Object.assign(mine, { score: res.score, parts: res.parts, at: new Date().toISOString(), blind: false });
      r.value.reviewScore = res.reviewScore;
      const patch: RowPatch = { reviewScore: res.reviewScore, myScore: res.score || null, reviewers: detail.value.scores.filter((s) => s.score).length };
      if (res.score > 0 && r.value.status === "submitted") {
        r.value.status = "in_review";
        patch.status = "in_review";
      }
      emit("changed", patch);
    })
    .catch(() => load());
}

function copyLink() {
  if (r.value) copyText(`${window.location.origin}/forms/${props.formId}/responses?r=${r.value.id}`, "Link copied");
}

async function claim() {
  if (!r.value) return;
  await api(`/api/forms/${props.formId}/responses/${r.value.id}/claim`, { method: "POST" });
  r.value.status = "in_review";
  emit("changed", { status: "in_review" });
  toast.success("It's yours. They can't edit it while you review.");
  await load();
}

async function toggleStar() {
  if (!r.value) return;
  const starred = !r.value.starred;
  r.value.starred = starred;
  emit("changed", { starred });
  await api(`/api/forms/${props.formId}/responses/${r.value.id}`, { method: "PATCH", body: { starred } }).catch(() => {
    if (r.value) r.value.starred = !starred;
    emit("changed", { starred: !starred });
  });
}

async function remove() {
  if (!r.value) return;
  if (!(await confirm({ title: "Delete this response?", body: "Their answers and uploads are deleted for good. This can't be undone.", confirm: "Delete", danger: true }))) return;
  await api(`/api/forms/${props.formId}/responses/${r.value.id}`, { method: "DELETE" });
  toast.success("Deleted");
  emit("deleted");
}

async function onDecided(res: { status: ResponseStatus; eventId: string; undoable: boolean; lines: string[]; decision: string }) {
  if (!r.value) return;
  const id = r.value.id;
  const from = r.value.status;
  r.value.status = res.status;
  emit("changed", { status: res.status });
  const past = res.status === "accepted" ? "Accepted" : res.status === "rejected" ? "Rejected" : "Asked for more info";
  const extra = res.lines.length ? ` · ${res.lines.join(" · ")}` : "";
  if (res.undoable) {
    toast.success(`${past}${extra}`, {
      action: {
        label: "Undo",
        run: async () => {
          const u = await api<{ status: ResponseStatus }>(`/api/forms/${props.formId}/responses/${id}/undo`, { method: "POST", body: { eventId: res.eventId } });
          emit("changed", { status: u.status });
          if (props.responseId === id) await load();
          toast.info(`Back to ${u.status === from ? "how it was" : u.status}`);
        },
      },
    });
  } else toast.success(`${past}${extra}`);
  await load();
}

defineExpose({
  decide: (d: "accepted" | "needs_info" | "rejected") => decisionBar.value?.open(d),
  decisionOpen: () => decisionBar.value?.isOpen() ?? false,
  closeDecision: () => decisionBar.value?.close(),
  toggleStar,
});
</script>

<template>
  <div class="rd">
    <div v-if="error" class="empty">
      <h3>Couldn't load this response</h3>
      <p>{{ error }}</p>
      <button class="btn btn-sm" style="margin-top: 10px" @click="load">Try again</button>
    </div>
    <div v-else-if="!detail" class="rd-loading">
      <div class="skeleton" style="height: 28px; width: 50%" />
      <div class="skeleton" style="height: 14px; width: 30%" />
      <div class="skeleton" style="height: 120px" />
    </div>
    <template v-else-if="r">
      <header class="rd-head">
        <div class="row row-between" style="align-items: flex-start">
          <div class="stack stack-sm grow" style="gap: 4px">
            <div class="row row-wrap">
              <button class="btn btn-ghost btn-sm btn-icon rd-back" aria-label="Back to the list" @click="emit('close')">←</button>
              <h2 class="rd-name">{{ name }}</h2>
              <UiStatus :value="r.status" :label="!reviewable && r.status !== 'draft' && r.status !== 'withdrawn' ? 'Sent' : undefined" />
              <span v-if="r.respondent?.verificationStatus === 'verified'" class="badge tone-green" title="Hack Club verified their identity">✓ Verified</span>
              <span v-else-if="r.respondent?.verificationStatus" class="badge tone-gray">{{ r.respondent.verificationStatus.replace(/_/g, " ") }}</span>
              <span v-if="r.respondent?.yswsEligible === true" class="badge tone-blue">YSWS eligible</span>
              <span v-if="r.own" class="badge tone-purple">You</span>
            </div>
            <div class="rd-meta small muted">
              <span v-if="r.snapshot?.email"><a :href="`mailto:${r.snapshot.email}`">{{ r.snapshot.email }}</a></span>
              <span v-if="r.snapshot?.slackId" class="mono" title="Slack ID">{{ r.snapshot.slackId }} <button class="linklike" :aria-label="'Copy Slack ID'" @click="copyText(r.snapshot.slackId!, 'Slack ID copied')">copy</button></span>
              <span v-if="r.submittedAt" :title="fmtDateTime(r.submittedAt)">Sent {{ timeAgo(r.submittedAt) }}</span>
              <span v-else>Started {{ timeAgo(r.createdAt) }} (not sent)</span>
              <span v-if="r.version">Version {{ r.version }}</span>
              <span v-if="duration">Took {{ duration }}</span>
              <span v-if="r.meta.embedded">Embedded</span>
              <span v-if="r.assignee">Assigned to {{ r.assignee.name ?? "someone" }}</span>
            </div>
          </div>
          <div class="row">
            <button class="btn btn-ghost btn-sm btn-icon rd-star" :aria-pressed="r.starred" :title="r.starred ? 'Unstar (S)' : 'Star (S)'" @click="toggleStar">{{ r.starred ? "★" : "☆" }}</button>
            <UiMenu>
              <a :href="`/api/forms/${formId}/export?format=json`" target="_blank">Download all as JSON</a>
              <button @click="copyLink">Copy link to this response</button>
              <template v-if="detail.canEdit">
                <hr />
                <button class="danger" @click="remove">Delete response</button>
              </template>
            </UiMenu>
          </div>
        </div>
        <div v-if="(r.score !== null && quizMax > 0) || r.reviewScore !== null" class="row row-wrap" style="margin-top: 8px">
          <span v-if="r.score !== null && quizMax > 0" class="badge tone-orange">Quiz score {{ r.score }} / {{ quizMax }}</span>
          <span v-if="r.reviewScore !== null" class="badge tone-yellow">★ {{ r.reviewScore.toFixed(2) }} avg review</span>
        </div>
      </header>

      <section v-if="reviewable && detail.canDecide" class="rd-section rd-decide">
        <div v-if="r.status === 'submitted'" class="row row-between rd-claim">
          <span class="small text-2">New. Claim it so they can't edit it while you review.</span>
          <button class="btn btn-sm" @click="claim">I'm on it</button>
        </div>
        <InboxDecisionBar ref="decisionBar" :form-id="formId" :response-id="r.id" :status="r.status" :notify-default="detail.notifyDefault" :locked="locked" @decided="onDecided" />
        <blockquote v-if="r.decisionNote && ['accepted', 'rejected', 'needs_info'].includes(r.status)" class="rd-note">
          <span class="small muted">Note sent with the decision</span>
          {{ r.decisionNote }}
        </blockquote>
      </section>

      <section v-if="reviewable && detail.canDecide && !detail.scored.length" class="rd-section">
        <div class="row row-between row-wrap">
          <div class="stack stack-sm" style="gap: 2px">
            <span class="section-title">Your score</span>
            <UiStars :model-value="mine?.score ?? 0" :readonly="scoreLocked" @update:model-value="rate(null, $event)" />
          </div>
          <div v-if="others.length" class="stack stack-sm" style="gap: 2px; align-items: flex-end">
            <span class="section-title">Other reviewers</span>
            <span v-for="s in others" :key="s.actorId" class="small">{{ s.name ?? "Someone" }} · ★ {{ s.score ?? "–" }}<span v-if="s.blind" class="muted"> (blind)</span></span>
          </div>
        </div>
      </section>
      <section v-else-if="reviewable && detail.scored.length" class="rd-section">
        <div class="row row-between row-wrap">
          <span class="small text-2">
            Rate each <span class="badge tone-yellow">scored</span> question below. Your overall:
            <strong>{{ mine?.score ? `${mine.score}★` : "not yet" }}</strong>
          </span>
          <span v-if="others.length" class="small muted">{{ others.map((s) => `${s.name ?? "Someone"} ${s.score ?? "–"}★${s.blind ? " (blind)" : ""}`).join(" · ") }}</span>
        </div>
      </section>

      <section class="rd-section">
        <InboxAnswerView
          :definition="detail.definition"
          :answers="r.answers"
          :files="detail.files"
          :scored="detail.scored"
          :my-parts="reviewable && detail.canDecide && detail.scored.length ? (mine?.parts ?? {}) : null"
          :other-parts="otherParts"
          :score-disabled="scoreLocked"
          @rate="rate"
        />
      </section>

      <section v-if="urlParams.length || variables.length" class="rd-section">
        <div class="section-title" style="margin-bottom: 6px">Extra data</div>
        <dl class="rd-kv">
          <template v-for="[k, v] in urlParams" :key="`u-${k}`"><dt>?{{ k }}</dt><dd>{{ v }}</dd></template>
          <template v-for="[k, v] in variables" :key="`v-${k}`"><dt>{{ k }}</dt><dd>{{ v }}</dd></template>
        </dl>
      </section>

      <section v-if="detail.others.length" class="rd-section">
        <div class="section-title" style="margin-bottom: 6px">Their other responses</div>
        <div class="row row-wrap">
          <button v-for="o in detail.others" :key="o.id" class="btn btn-sm" @click="emit('open', o.id)">
            <UiStatus :value="o.status" /> <span class="muted small">{{ fmtDate(o.submittedAt) }}</span>
          </button>
        </div>
      </section>

      <section class="rd-section">
        <InboxTimeline :events="detail.events" :form-id="formId" :response-id="r.id" :can-comment="detail.canDecide || detail.canEdit" @added="addEvent" />
      </section>
    </template>
  </div>
</template>

<style>
.rd {
  display: flex;
  flex-direction: column;
}
.rd-loading {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 24px;
}
.rd-head {
  padding: 18px 24px 14px;
  border-bottom: 1px solid var(--border);
}
.rd-name {
  font-size: 19px;
}
.rd-back {
  display: none;
}
.rd-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}
.rd-meta a {
  color: inherit;
}
.rd-star {
  font-size: 18px;
  color: #f5a623;
}
.rd-section {
  padding: 14px 24px;
  border-bottom: 1px solid var(--border);
}
.rd-section:last-child {
  border-bottom: 0;
}
.rd-decide {
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface-2);
}
.rd-claim {
  padding: 8px 10px;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;
  background: var(--surface);
}
.rd-note {
  margin: 0;
  padding: 8px 12px;
  border-left: 3px solid var(--border-strong);
  background: var(--surface);
  border-radius: 0 8px 8px 0;
  white-space: pre-wrap;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rd-kv {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  margin: 0;
  font-size: 13px;
}
.rd-kv dt {
  font-family: var(--mono);
  color: var(--muted);
}
.rd-kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.linklike {
  border: 0;
  background: none;
  padding: 0;
  color: var(--blue);
  cursor: pointer;
  font-size: 11px;
}
@media (max-width: 900px) {
  .rd-back {
    display: inline-flex;
  }
  .rd-head,
  .rd-section {
    padding-left: 14px;
    padding-right: 14px;
  }
}
</style>
