<script setup lang="ts">
import { STATUS_LABEL, type ResponseStatus } from "#shared/forms/types";

export type ActivityEvent = { id: string; kind: string; body: string | null; meta: Record<string, unknown>; createdAt: string; actor: { id: string; name: string | null; me: boolean } | null };
const props = defineProps<{ events: ActivityEvent[]; formId: string; responseId: string; canComment: boolean }>();
const emit = defineEmits<{ added: [] }>();
const draft = ref("");
const busy = ref(false);
const MOVED: Record<string, string> = { accepted: "accepted it", rejected: "rejected it", needs_info: "asked for more", in_review: "started reviewing", withdrawn: "withdrew it" };

function describe(e: ActivityEvent) {
  const m = e.meta as { to?: ResponseStatus; score?: number; blind?: boolean; by?: string };
  const who = e.actor?.me ? "You" : (e.actor?.name ?? (m.by === "respondent" || e.kind === "notify" ? "The respondent" : "Someone"));
  const did =
    e.kind === "status"
      ? (MOVED[m.to ?? ""] ?? `moved it to ${STATUS_LABEL[m.to!] ?? "another status"}`)
      : e.kind === "score"
        ? m.score
          ? `scored it ${m.score} of 5${m.blind ? " with the name hidden" : ""}`
          : "cleared their score"
        : ({ edit: m.by === "team" ? "edited the answers" : "edited their answers", notify: "got a message", comment: "left a note" }[e.kind] ?? e.kind);
  return { who, did };
}
async function add() {
  if (!draft.value.trim()) return;
  busy.value = true;
  try {
    await api(`/api/forms/${props.formId}/responses/${props.responseId}/comment`, { method: "POST", body: { body: draft.value } });
    draft.value = "";
    emit("added");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="grid gap-5">
    <form v-if="canComment" class="grid justify-items-end gap-2" @submit.prevent="add">
      <UTextarea v-model="draft" autoresize :rows="2" placeholder="Leave a note for your team. The respondent never sees it." aria-label="Note" @keydown.enter.meta.prevent="add" @keydown.enter.ctrl.prevent="add" />
      <UButton type="submit" size="sm" color="neutral" variant="outline" label="Add note" :disabled="!draft.trim()" :loading="busy" />
    </form>
    <ol v-if="events.length" class="grid gap-4">
      <li v-for="e in [...events].reverse()" :key="e.id" class="text-sm">
        <p><span class="font-medium">{{ describe(e).who }}</span> {{ describe(e).did }} <span class="text-xs text-muted" :title="fmtDateTime(e.createdAt)">{{ timeAgo(e.createdAt) }}</span></p>
        <p v-if="e.body && e.kind !== 'notify'" class="mt-1 whitespace-pre-wrap rounded-md bg-elevated/60 px-3 py-2">{{ e.body }}</p>
        <details v-for="(c, i) in (e.meta.changes as { label: string; from: string; to: string }[] | undefined) ?? []" :key="`c${i}`" class="mt-1 rounded-md bg-elevated/60 px-3 py-2">
          <summary class="cursor-pointer">{{ c.label }}</summary>
          <dl class="mt-2 grid gap-2"><div v-for="[k, v] in [['Before', c.from], ['After', c.to]]" :key="k"><dt class="text-xs text-muted">{{ k }}</dt><dd class="whitespace-pre-wrap break-words">{{ v || "No answer" }}</dd></div></dl>
        </details>
        <p v-for="(l, i) in (e.meta.lines as string[] | undefined) ?? []" :key="i" class="mt-0.5 text-xs text-muted">{{ l }}</p>
      </li>
    </ol>
    <p v-else class="text-sm text-muted">Nothing has happened yet.</p>
  </div>
</template>
