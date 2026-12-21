<script setup lang="ts">
import { formPrompt } from "#shared/ai/form";
import { TEMPLATES } from "#shared/forms/templates";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{ folderId?: string }>();
const { meta } = useMeta();
const step = ref<"start" | "templates" | "ai">("start");
const busy = ref<string | null>(null);
const description = ref("");
const where = ref<"here" | "own">("here");
const reply = ref("");
const error = ref<string | null>(null);
watch(open, (v) => v && ((step.value = "start"), (error.value = null), meta.value && !meta.value.ai && (where.value = "own")));

const templates = TEMPLATES.filter((t) => t.key !== "blank");
async function create(template: string) {
  busy.value = template;
  try {
    const { id } = await api<{ id: string }>("/api/forms", { method: "POST", body: { template, folderId: props.folderId } });
    await navigateTo(`/forms/${id}/edit`);
  } finally {
    busy.value = null;
  }
}
async function write() {
  busy.value = "ai";
  error.value = null;
  try {
    const { id } = await api<{ id: string }>("/api/ai/form", { method: "POST", toast: false, body: where.value === "own" ? { reply: reply.value } : { prompt: description.value } });
    await navigateTo(`/forms/${id}/edit`);
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = null;
  }
}
const START = [
  { key: "blank", icon: "i-lucide-file-plus", title: "Start from scratch", text: "An empty page" },
  { key: "templates", icon: "i-lucide-layout-template", title: "Use a template", text: "Sign-ups, surveys, quizzes and more" },
  { key: "ai", icon: "i-lucide-wand-sparkles", title: "Write it with AI", text: "Describe it, then edit" },
] as const;
const choose = (key: (typeof START)[number]["key"]) => (key === "blank" ? create("blank") : (step.value = key));
</script>

<template>
  <UModal v-model:open="open" :title="step === 'templates' ? 'Templates' : step === 'ai' ? 'Write it with AI' : 'New form'" :ui="{ content: 'max-w-2xl', footer: 'justify-between' }">
    <template #body>
      <div v-if="step === 'start'" class="grid gap-3 sm:grid-cols-3">
        <button v-for="s in START" :key="s.key" type="button" class="grid gap-1 rounded-lg border border-default p-4 text-left hover:border-accented hover:bg-elevated/40 cursor-pointer disabled:opacity-60" :disabled="!!busy" @click="choose(s.key)">
          <UIcon :name="busy === s.key ? 'i-lucide-loader-circle' : s.icon" class="mb-3 size-6 text-primary" :class="busy === s.key && 'animate-spin'" />
          <span class="text-sm font-medium text-highlighted">{{ s.title }}</span>
          <span class="text-xs text-muted">{{ s.text }}</span>
        </button>
      </div>
      <div v-else-if="step === 'templates'" class="grid gap-2 sm:grid-cols-2">
        <button v-for="t in templates" :key="t.key" type="button" class="flex items-center gap-3 rounded-md border border-default p-3 text-left hover:border-accented hover:bg-elevated/40 cursor-pointer" :disabled="!!busy" @click="create(t.key)">
          <UIcon :name="busy === t.key ? 'i-lucide-loader-circle' : 'i-lucide-file-text'" class="size-5 shrink-0 text-muted" :class="busy === t.key && 'animate-spin'" />
          <span><span class="block text-sm font-medium text-highlighted">{{ t.label }}</span><span class="text-xs text-muted">{{ t.description }}</span></span>
        </button>
      </div>
      <form v-else class="grid gap-4" @submit.prevent>
        <UTabs v-model="where" :content="false" size="sm" :items="[{ label: 'Write it here', value: 'here' }, { label: 'Use your own AI', value: 'own' }]" />
        <UAlert v-if="where === 'here' && meta && !meta.ai" color="warning" variant="subtle" title="AI isn't set up on this server" description="Use your own AI instead, or ask an admin to add an AI_API_KEY." />
        <UFormField label="What's the form for?"><UTextarea v-model="description" autofocus :rows="5" placeholder="Sign-up for a weekend game jam: name, email, age, experience level, whether they need a travel grant and dietary needs" /></UFormField>
        <OwnAgent v-if="where === 'own'" v-model="reply" :prompt="formPrompt(description)" />
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
      </form>
    </template>
    <template v-if="step !== 'start'" #footer>
      <UButton color="neutral" variant="ghost" icon="i-lucide-arrow-left" label="Back" :disabled="!!busy" @click="step = 'start'" />
      <UButton v-if="step === 'ai'" :label="busy ? 'Writing your form' : 'Create form'" :loading="busy === 'ai'" :disabled="where === 'own' ? !reply.trim() : !description.trim() || !meta?.ai" @click="write" />
    </template>
  </UModal>
</template>
