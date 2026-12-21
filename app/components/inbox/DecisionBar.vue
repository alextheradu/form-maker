<script setup lang="ts">
import type { Decision, ResponseStatus } from "#shared/forms/types";

const props = defineProps<{ formId: string; responseId: string; status: ResponseStatus; notifyDefault: boolean; locked: string | null }>();
const emit = defineEmits<{ decided: [r: { status: ResponseStatus; eventId: string; undoable: boolean; lines: string[]; decision: Decision; note: string }] }>();

const DECISIONS: { value: Decision; label: string; key: string; past: string; tone: string }[] = [
  { value: "accepted", label: "Accept", key: "a", past: "Accepted", tone: "green" },
  { value: "needs_info", label: "Needs info", key: "n", past: "Asked for more info", tone: "yellow" },
  { value: "rejected", label: "Reject", key: "r", past: "Rejected", tone: "red" },
];
const PLACEHOLDER: Record<Decision, string> = {
  accepted: "Optional note for them, e.g. what happens next",
  needs_info: "What should they add or change?",
  rejected: "Why not? They'll see this.",
};

const mode = ref<Decision | null>(null);
const note = ref("");
const notify = ref(props.notifyDefault);
const busy = ref(false);
const textarea = ref<HTMLTextAreaElement | null>(null);
watch(
  () => props.responseId,
  () => {
    mode.value = null;
    note.value = "";
    notify.value = props.notifyDefault;
  },
);

function open(d: Decision) {
  if (props.locked) return;
  mode.value = mode.value === d ? null : d;
  if (mode.value) nextTick(() => textarea.value?.focus());
}
defineExpose({ open, close: () => (mode.value = null), isOpen: () => !!mode.value });

async function submit() {
  if (!mode.value || busy.value) return;
  if (mode.value !== "accepted" && !note.value.trim()) {
    textarea.value?.focus();
    useToast().error(mode.value === "needs_info" ? "Tell them what to add or change" : "Add a short reason. They'll see it.");
    return;
  }
  busy.value = true;
  try {
    const res = await api<{ eventId: string; undoable: boolean; lines: string[]; status: ResponseStatus }>(`/api/forms/${props.formId}/responses/${props.responseId}/decide`, {
      method: "POST",
      body: { decision: mode.value, note: note.value, notify: notify.value },
    });
    emit("decided", { ...res, decision: mode.value, note: note.value });
    mode.value = null;
    note.value = "";
  } finally {
    busy.value = false;
  }
}
function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
  if (e.key === "Escape") {
    e.stopPropagation();
    mode.value = null;
  }
}
const current = computed(() => DECISIONS.find((d) => d.value === props.status));
</script>

<template>
  <div class="decision">
    <div class="row row-wrap">
      <button
        v-for="d in DECISIONS"
        :key="d.value"
        type="button"
        class="btn btn-sm decision-btn"
        :data-tone="d.tone"
        :aria-pressed="mode === d.value"
        :data-current="status === d.value || undefined"
        :disabled="!!locked"
        :title="locked ?? `${d.label} (${d.key.toUpperCase()})`"
        @click="open(d.value)"
      >
        {{ d.label }} <kbd>{{ d.key }}</kbd>
      </button>
      <span v-if="current && !mode" class="small muted">Currently {{ current.past.toLowerCase() }}</span>
      <span v-if="locked" class="small muted">{{ locked }}</span>
    </div>
    <form v-if="mode" class="decision-form" @submit.prevent="submit" @keydown="onKey">
      <textarea ref="textarea" v-model="note" class="textarea" rows="3" maxlength="2000" :placeholder="PLACEHOLDER[mode]" :aria-label="`Note for ${mode}`" />
      <div class="row row-between row-wrap">
        <label class="check"><input v-model="notify" type="checkbox" /> Message them (Slack DM, or email)</label>
        <div class="row">
          <button type="button" class="btn btn-sm btn-ghost" @click="mode = null">Cancel</button>
          <button type="submit" class="btn btn-sm btn-dark" :disabled="busy">
            <span v-if="busy" class="spinner" style="width: 12px; height: 12px" />
            {{ DECISIONS.find((d) => d.value === mode)!.label }} <kbd class="kbd-on-dark">⌘↵</kbd>
          </button>
        </div>
      </div>
    </form>
  </div>
</template>

<style>
.decision {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.decision-btn kbd {
  font-size: 10px;
  opacity: 0.6;
}
.decision-btn[data-tone="green"][aria-pressed="true"],
.decision-btn[data-tone="green"][data-current] {
  background: #dcf7ee;
  border-color: #8edcc3;
  color: #0b7a5b;
}
.decision-btn[data-tone="yellow"][aria-pressed="true"],
.decision-btn[data-tone="yellow"][data-current] {
  background: #fdf3d3;
  border-color: #ecd486;
  color: #8a6200;
}
.decision-btn[data-tone="red"][aria-pressed="true"],
.decision-btn[data-tone="red"][data-current] {
  background: #fde3e7;
  border-color: #f2a8b4;
  color: #b4213a;
}
.kbd-on-dark {
  background: transparent;
  color: inherit;
  border-color: rgba(255, 255, 255, 0.35);
  opacity: 0.8;
}
.decision-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface-2);
}
</style>
