<script setup lang="ts">
// Correcting someone's answers, with the same inputs they had.
import type { Answers, FormDefinition, FormField } from "#shared/forms/types";
import { DEFAULT_LABELS } from "#shared/forms/types";
import { isCorrectable, isInput } from "#shared/forms/fields";
import { stripMarkdown } from "#shared/forms/markdown";
import { sanitizeTheme } from "#shared/theme/schema";
import { RUN, type RunCtx } from "../form/context";

const props = defineProps<{ formId: string; responseId: string; definition: FormDefinition; answers: Answers }>();
const emit = defineEmits<{ saved: []; cancel: [] }>();
const theme = sanitizeTheme({ typography: { baseSize: 14 }, layout: { density: "compact" } });
const draft = ref<Answers>(structuredClone(toRaw(props.answers)));
const errors = ref<Record<string, string>>({});
const busy = ref(false);
const inputs = computed(() => props.definition.pages.flatMap((p) => p.fields).filter((f) => isInput(f.type)));
const fields = computed(() => inputs.value.filter((f) => isCorrectable(f.type) && (f.type !== "hidden" || props.answers[f.id] !== undefined)).map((f): FormField => ({ ...f, width: undefined, help: undefined, required: undefined, hideLabel: undefined })));
const fixed = computed(() => inputs.value.filter((f) => !isCorrectable(f.type) && props.answers[f.id] !== undefined).map((f) => stripMarkdown(f.label)));
const changes = computed(() => Object.fromEntries(fields.value.filter((f) => JSON.stringify(draft.value[f.id] ?? null) !== JSON.stringify(props.answers[f.id] ?? null)).map((f) => [f.id, draft.value[f.id] ?? null])));
const count = computed(() => Object.keys(changes.value).length);

const run: RunCtx = { slug: "", preview: false, static: false, labels: DEFAULT_LABELS, keyed: false, files: new Map(), headers: () => ({}), answers: () => draft.value, url: {}, due: () => 0 };
provide(RUN, run);

function set(id: string, value: unknown) {
  draft.value = { ...draft.value, [id]: value as Answers[string] };
  delete errors.value[id];
}
async function save() {
  busy.value = true;
  errors.value = {};
  try {
    await $fetch(`/api/forms/${props.formId}/responses/${props.responseId}/answers`, { method: "PUT", body: { answers: changes.value } });
    notifySuccess("Answers updated");
    emit("saved");
  } catch (e) {
    const data = (e as { data?: { statusMessage?: string; data?: { errors?: Record<string, string> } } }).data;
    errors.value = data?.data?.errors ?? {};
    const first = Object.keys(errors.value)[0];
    if (first) nextTick(() => document.querySelector(`.results-edit [data-field="${first}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
    else notifyError(data?.statusMessage ?? "Couldn't save. Check your connection and try again.");
  } finally {
    busy.value = false;
  }
}
defineExpose({ dirty: computed(() => count.value > 0) });
</script>

<template>
  <form class="results-edit" novalidate @submit.prevent="save">
    <FormTheme :theme="theme" contained>
      <div class="grid gap-5"><FormField v-for="f in fields" :key="f.id" :field="f" :model-value="draft[f.id]" :error="errors[f.id]" :pipe="(t) => t ?? ''" @update:model-value="set(f.id, $event)" /></div>
    </FormTheme>
    <p v-if="fixed.length" class="mt-5 text-sm text-muted">Can't be changed here: {{ fixed.join(", ") }}.</p>
    <div class="sticky bottom-0 -mx-5 -mb-5 mt-5 flex items-center gap-2 border-t border-default bg-default px-5 py-3">
      <span class="flex-1 text-sm text-muted">{{ count ? "They won't get a message about this." : "Nothing changed yet." }}</span>
      <UButton type="button" color="neutral" variant="ghost" label="Cancel" @click="emit('cancel')" />
      <UButton type="submit" label="Save" :loading="busy" :disabled="!count" />
    </div>
  </form>
</template>
