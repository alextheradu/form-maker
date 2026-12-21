<script setup lang="ts">
import type { Decision, ResponseStatus } from "#shared/forms/types";

const props = defineProps<{ formId: string; responseId: string; status: ResponseStatus; notifyDefault: boolean }>();
const emit = defineEmits<{ decided: [status: ResponseStatus] }>();
const OPTIONS: { value: Decision; label: string; past: string; color: "success" | "warning" | "error"; note: string }[] = [
  { value: "accepted", label: "Accept", past: "Accepted", color: "success", note: "Optional note, like what happens next" },
  { value: "needs_info", label: "Ask for more", past: "Asked for more", color: "warning", note: "What should they add or change?" },
  { value: "rejected", label: "Reject", past: "Rejected", color: "error", note: "Why not? They'll see this." },
];
const mode = ref<Decision | null>(null);
const chosen = computed(() => OPTIONS.find((o) => o.value === mode.value));
const note = ref("");
const notify = ref(props.notifyDefault);
const busy = ref(false);
const toast = useToast();
watch(
  () => props.responseId,
  () => {
    mode.value = null;
    note.value = "";
    notify.value = props.notifyDefault;
  },
);
const url = (action: string) => `/api/forms/${props.formId}/responses/${props.responseId}/${action}`;

async function decide() {
  const option = chosen.value!;
  busy.value = true;
  try {
    const undoUrl = url("undo");
    const res = await api<{ eventId: string; undoable: boolean; lines: string[]; status: ResponseStatus }>(url("decide"), { method: "POST", body: { decision: option.value, note: note.value, notify: notify.value } });
    emit("decided", res.status);
    mode.value = null;
    note.value = "";
    const undo = async () => emit("decided", (await api<{ status: ResponseStatus }>(undoUrl, { method: "POST", body: { eventId: res.eventId } })).status);
    toast.add({ title: option.past, description: res.lines.join(". ") || undefined, color: "success", icon: "i-lucide-check", actions: res.undoable ? [{ label: "Undo", color: "neutral", variant: "outline", onClick: () => void undo() }] : [] });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="grid gap-3">
    <div class="flex gap-2"><UButton v-for="o in OPTIONS" :key="o.value" :label="status === o.value ? o.past : o.label" :color="mode === o.value || status === o.value ? o.color : 'neutral'" :variant="mode === o.value ? 'solid' : status === o.value ? 'subtle' : 'outline'" block @click="mode = mode === o.value ? null : o.value" /></div>
    <form v-if="chosen" class="grid gap-3" @submit.prevent="decide">
      <UTextarea v-model="note" autofocus autoresize :rows="2" :placeholder="chosen.note" aria-label="Note" @keydown.enter.meta.prevent="decide" @keydown.enter.ctrl.prevent="decide" />
      <div class="flex items-center justify-between">
        <UCheckbox v-model="notify" label="Tell them" size="sm" :disabled="!notifyDefault" />
        <div class="flex gap-2"><UButton size="sm" color="neutral" variant="ghost" label="Cancel" @click="mode = null" /><UButton type="submit" size="sm" :color="chosen.color" :label="chosen.label" :loading="busy" :disabled="chosen.value !== 'accepted' && !note.trim()" /></div>
      </div>
    </form>
  </div>
</template>
