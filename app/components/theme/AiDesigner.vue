<script setup lang="ts">
// Designs a theme from a description, a GitHub repo, a website or screenshots, here or in someone's own AI.
import { themePrompt } from "#shared/ai/theme";
import type { Theme } from "#shared/theme/schema";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{ base?: Theme; formTitle?: string }>();
const emit = defineEmits<{ apply: [theme: Theme] }>();
const { meta } = useMeta();

type Shot = { id: number; mime: string; data: string; preview: string };
type Result = { theme: Theme; sources: string[]; missing: string[] };
const MAX_SHOTS = 6;

const where = ref<"here" | "own">("here");
watch(open, (v) => v && meta.value && !meta.value.ai && (where.value = "own"));
const reply = ref("");
const change = ref("");
const prompt = ref("");
const repo = ref("");
const site = ref("");
const shots = ref<Shot[]>([]);
const adjust = ref(false);
const over = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const result = ref<Result | null>(null);
const picker = useTemplateRef("picker");
let nextId = 1;
const ownPrompt = computed(() => themePrompt({ prompt: prompt.value, repo: repo.value, url: site.value, base: adjust.value ? props.base : undefined, formTitle: props.formTitle }));
const ready = computed(() => !!(prompt.value.trim() || repo.value.trim() || site.value.trim() || shots.value.length));

async function addShots(files: Iterable<File> | null | undefined) {
  for (const file of files ?? []) {
    if (shots.value.length >= MAX_SHOTS) return notifyInfo(`Up to ${MAX_SHOTS} screenshots`);
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) notifyError(`${file.name} isn't a PNG, JPEG, GIF or WebP image`);
    else if (file.size > 5 * 1024 * 1024) notifyError(`${file.name} is larger than 5 MB`);
    else {
      const url = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      shots.value.push({ id: nextId++, mime: file.type, data: url.slice(url.indexOf(",") + 1), preview: url });
    }
  }
}
function onPaste(e: ClipboardEvent) {
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) {
    e.preventDefault();
    addShots(files);
  }
}

async function ask(body: object) {
  busy.value = true;
  error.value = null;
  try {
    result.value = await api<Result>("/api/ai/theme", { method: "POST", toast: false, body });
    change.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
const generate = () =>
  ask({
    prompt: prompt.value.trim() || undefined,
    repo: repo.value.trim() || undefined,
    url: site.value.trim() || undefined,
    images: shots.value.map(({ data, mime }) => ({ data, mime })),
    base: adjust.value ? props.base : undefined,
    formTitle: props.formTitle,
  });
const usePasted = () => ask({ reply: reply.value });
const refine = () => ask({ prompt: change.value.trim(), base: result.value!.theme, formTitle: props.formTitle });
const fileName = (url: string) => decodeURIComponent(url.split("/").pop() || url);
function apply() {
  emit("apply", result.value!.theme);
  open.value = false;
  result.value = null;
  reply.value = "";
}
</script>

<template>
  <UModal v-model:open="open" title="Design with AI" :description="result ? undefined : 'Describe a look, or give it something to match.'" :dismissible="!busy" :ui="{ content: result ? 'max-w-3xl' : 'max-w-xl', footer: 'justify-end' }">
    <template #body>
      <div v-if="result" class="grid gap-4">
        <ThemeSample :theme="result.theme" :title="formTitle" class="h-[26rem]" :class="busy && 'opacity-50'" />
        <div>
          <p class="font-medium text-highlighted">{{ result.theme.name }}</p>
          <p v-if="result.sources.length" class="text-sm text-muted">Based on {{ result.sources.join(", ") }}</p>
          <p v-if="result.missing.length" class="text-sm text-muted">Left out because {{ result.missing.length === 1 ? "it" : "they" }} wouldn't load: {{ result.missing.map(fileName).join(", ") }}</p>
        </div>
        <form v-if="meta?.ai" class="flex gap-2" @submit.prevent="change.trim() && refine()">
          <UInput v-model="change" class="flex-1" :disabled="busy" placeholder="Ask for a change, like a lighter title bar" aria-label="Ask for a change" />
          <UButton type="submit" color="neutral" variant="outline" :label="busy ? 'Changing' : 'Change'" :loading="busy" :disabled="!change.trim()" />
        </form>
        <p v-else class="text-sm text-muted">To change something, ask your AI for a new version and paste that.</p>
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
      </div>
      <form v-else class="grid gap-4" @paste="onPaste" @submit.prevent="where === 'here' && meta?.ai && ready && generate()">
        <UTabs v-model="where" :content="false" size="sm" :items="[{ label: 'Design it here', value: 'here' }, { label: 'Use your own AI', value: 'own' }]" />
        <UAlert v-if="where === 'here' && meta && !meta.ai" color="warning" variant="subtle" title="AI isn't set up on this server" description="Use your own AI instead, or ask an admin to add an AI_API_KEY." />
        <UFormField label="Description"><UTextarea v-model="prompt" autofocus autoresize :rows="3" placeholder="Dark, near-black background with a soft violet accent and generous spacing" /></UFormField>
        <div class="grid grid-cols-2 gap-3">
          <UFormField label="GitHub repository"><UInput v-model="repo" icon="i-simple-icons-github" placeholder="hackclub/disposition" /></UFormField>
          <UFormField label="Website"><UInput v-model="site" icon="i-lucide-globe" placeholder="https://hackclub.com" /></UFormField>
        </div>
        <UFormField v-if="where === 'here'" label="Screenshots">
          <div class="flex flex-wrap gap-2 rounded-md border border-dashed border-accented p-2" :class="over && 'border-primary bg-primary/5'" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="((over = false), addShots($event.dataTransfer?.files))">
            <div v-for="s in shots" :key="s.id" class="group relative size-16 overflow-hidden rounded border border-default">
              <img :src="s.preview" alt="" class="size-full object-cover" />
              <button type="button" class="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded bg-inverted/80 text-inverted cursor-pointer" aria-label="Remove screenshot" @click="shots = shots.filter((x) => x.id !== s.id)"><UIcon name="i-lucide-x" /></button>
            </div>
            <UButton v-if="shots.length < MAX_SHOTS" type="button" color="neutral" variant="ghost" icon="i-lucide-image-plus" label="Drop, paste or choose images" class="h-16" @click="picker?.click()" />
            <input ref="picker" type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden @change="addShots(($event.target as HTMLInputElement).files)" />
          </div>
        </UFormField>
        <UCheckbox v-if="base" v-model="adjust" label="Adjust the current theme instead of starting over" />
        <template v-if="where === 'own'">
          <p class="text-sm text-muted">Have screenshots? Attach them to your AI along with the prompt.</p>
          <OwnAgent v-model="reply" :prompt="ownPrompt" />
        </template>
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
      </form>
    </template>
    <template #footer>
      <template v-if="result">
        <UButton color="neutral" variant="outline" label="Start again" :disabled="busy" @click="((result = null), (error = null))" />
        <UButton label="Use this theme" :disabled="busy" @click="apply" />
      </template>
      <UButton v-else-if="where === 'own'" label="Preview" :loading="busy" :disabled="!reply.trim()" @click="usePasted" />
      <UButton v-else :loading="busy" :disabled="!ready || !meta?.ai" :label="busy ? 'Designing, this takes up to a minute' : 'Generate'" @click="generate" />
    </template>
  </UModal>
</template>
