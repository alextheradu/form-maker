<script setup lang="ts">
import { STATUS_LABEL, type ResponseStatus } from "#shared/forms/types";

type TimelineEvent = {
  id: string;
  kind: string;
  body: string | null;
  meta: Record<string, unknown>;
  createdAt: string;
  actor: { id: string; name: string | null; slackId: string | null; me: boolean } | null;
};
const props = defineProps<{ events: TimelineEvent[]; formId: string; responseId: string; canComment: boolean }>();
const emit = defineEmits<{ added: [e: TimelineEvent] }>();
const draft = ref("");
const busy = ref(false);

const who = (e: TimelineEvent) => (e.actor ? (e.actor.me ? "You" : (e.actor.name ?? "Someone")) : e.meta?.by === "respondent" ? "They" : "Someone");
const VERB: Record<string, string> = { accepted: "accepted this", rejected: "rejected this", needs_info: "asked for more info", in_review: "started reviewing", withdrawn: "withdrew it", submitted: "moved it back to New" };

function describe(e: TimelineEvent): string {
  const m = (e.meta ?? {}) as { from?: ResponseStatus; to?: ResponseStatus; score?: number; blind?: boolean; kind?: string; via?: string; by?: string };
  switch (e.kind) {
    case "status":
      return m.to ? (VERB[m.to] ?? `moved it to ${STATUS_LABEL[m.to] ?? m.to}`) : "changed the status";
    case "score":
      return m.score ? `scored it ${m.score}★${m.blind ? " (blind)" : ""}` : "cleared their score";
    case "edit":
      return m.from === "needs_info" ? "updated their answers" : "edited their answers";
    case "notify":
      return `got a ${m.via === "slack" ? "Slack DM" : "message"}${m.kind === "received" ? " confirming we got it" : ""}`;
    case "comment":
      return "commented";
    default:
      return e.kind;
  }
}
const subject = (e: TimelineEvent) => (e.kind === "notify" ? "They" : who(e));
const lines = (e: TimelineEvent) => (Array.isArray(e.meta?.lines) ? (e.meta.lines as string[]) : []);

async function add() {
  const body = draft.value.trim();
  if (!body || busy.value) return;
  busy.value = true;
  try {
    const res = await api<{ event: Omit<TimelineEvent, "actor"> & { actor: { id: string; name: string | null; me: boolean } } }>(`/api/forms/${props.formId}/responses/${props.responseId}/comment`, { method: "POST", body: { body } });
    emit("added", { ...res.event, meta: res.event.meta ?? {}, actor: { ...res.event.actor, slackId: null } });
    draft.value = "";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="timeline">
    <div class="section-title">Activity &amp; notes</div>
    <ol v-if="events.length" class="tl-list">
      <li v-for="e in events" :key="e.id" class="tl-item" :data-kind="e.kind">
        <span class="tl-dot" aria-hidden="true" />
        <div class="grow">
          <div class="small">
            <strong>{{ subject(e) }}</strong> {{ describe(e) }}
            <span class="muted" :title="fmtDateTime(e.createdAt)"> · {{ timeAgo(e.createdAt) }}</span>
          </div>
          <p v-if="e.body && e.kind !== 'notify'" class="tl-body" :class="{ comment: e.kind === 'comment' }">{{ e.body }}</p>
          <ul v-if="lines(e).length" class="tl-lines">
            <li v-for="(l, i) in lines(e)" :key="i">{{ l }}</li>
          </ul>
        </div>
      </li>
    </ol>
    <p v-else class="small muted">Nothing yet.</p>
    <form v-if="canComment" class="stack stack-sm" @submit.prevent="add">
      <textarea v-model="draft" class="textarea" rows="2" maxlength="5000" placeholder="Add an internal note. They never see these." aria-label="Internal note" @keydown.meta.enter="add" @keydown.ctrl.enter="add" />
      <div class="row" style="justify-content: flex-end">
        <button type="submit" class="btn btn-sm" :disabled="!draft.trim() || busy">Add note</button>
      </div>
    </form>
  </div>
</template>

<style>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tl-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tl-item {
  display: flex;
  gap: 10px;
}
.tl-dot {
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--border-strong);
  flex-shrink: 0;
}
.tl-item[data-kind="comment"] .tl-dot {
  background: var(--blue);
}
.tl-item[data-kind="status"] .tl-dot {
  background: var(--purple);
}
.tl-item[data-kind="score"] .tl-dot {
  background: #f5a623;
}
.tl-body {
  font-size: 13px;
  margin-top: 3px;
  white-space: pre-wrap;
  color: var(--text-2);
  border-left: 2px solid var(--border);
  padding-left: 8px;
}
.tl-body.comment {
  background: var(--surface-2);
  border: 0;
  padding: 6px 10px;
  border-radius: 8px;
  color: var(--text);
}
.tl-lines {
  margin: 4px 0 0;
  padding-left: 16px;
  font-size: 12px;
  color: var(--muted);
}
</style>
