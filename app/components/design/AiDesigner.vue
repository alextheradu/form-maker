<script setup lang="ts">
// The AI theme designer: give it a description, a GitHub repo, a website and/or screenshots and it
// returns a complete theme. Used from the themes page and the form's Design tab.
import type { Theme } from "#shared/theme/schema";

const open = defineModel<boolean>("open", { default: false });
const props = withDefaults(defineProps<{ base?: Theme; formTitle?: string; applyLabel?: string; showSave?: boolean }>(), { applyLabel: "Apply theme", showSave: true });
const emit = defineEmits<{ apply: [theme: Theme, source: { from: string[] }] }>();

const { meta, load: loadMeta } = useMeta();
onMounted(() => loadMeta().catch(() => null));

type Shot = { id: number; name: string; mime: string; data: string; preview: string; size: number };

const prompt = ref("");
const repo = ref("");
const site = ref("");
const shots = ref<Shot[]>([]);
const tweak = ref(false);
const dragging = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const result = ref<{ theme: Theme; sources: string[]; usedImages: number; assetsFound: number } | null>(null);
const saved = ref(false);
const saving = ref(false);
const step = ref(0);
const fileInput = ref<HTMLInputElement | null>(null);
let shotId = 1;
let timer: ReturnType<typeof setInterval> | null = null;

const EXAMPLES = [
  { label: "Match hackclub/disposition", run: () => { repo.value = "hackclub/disposition"; prompt.value = "Make it feel like part of Disposition: its desktop windows, wallpaper and fonts."; } },
  { label: "Cozy pixel-art arcade", run: () => (prompt.value = "A cozy pixel-art arcade at night: deep purple background with stars, chunky pixel font for headings, neon pink and cyan accents, hard shadows.") },
  { label: "Clean Linear-style dark", run: () => (prompt.value = "Clean, minimal dark UI like Linear: near-black background with a faint radial glow, Inter, subtle borders, soft violet accent, generous spacing.") },
  { label: "Hand-drawn notebook", run: () => (prompt.value = "A hand-drawn notebook: lined paper background, handwriting-style headings, ink-blue accent, sketchy dashed borders.") },
  { label: "Retro 90s desktop", run: () => (prompt.value = "A 1995 desktop: teal background, gray bevelled window with a navy title bar, pixel font headings, square everything.") },
];

const steps = computed(() => {
  const s: string[] = [];
  if (repo.value.trim()) s.push("Reading the repo…", "Digging through stylesheets and components…");
  if (site.value.trim()) s.push("Loading the website…", "Reading its CSS…");
  if (shots.value.length) s.push("Looking at your screenshots…");
  s.push("Picking colors and type…", "Choosing a layout and background…", "Shaping cards, inputs and buttons…", "Adding finishing touches…", "Checking contrast…");
  return s;
});

const canGenerate = computed(() => !busy.value && (prompt.value.trim() || repo.value.trim() || site.value.trim() || shots.value.length));

function readFile(file: File): Promise<Shot | null> {
  return new Promise((resolve) => {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) {
      useToast().error(`${file.name || "That file"} isn't a PNG, JPEG, GIF or WebP image`);
      return resolve(null);
    }
    if (file.size > 5 * 1024 * 1024) {
      useToast().error(`${file.name || "That image"} is over 5 MB`);
      return resolve(null);
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve({ id: shotId++, name: file.name || "Pasted image", mime: file.type, data: url.slice(url.indexOf(",") + 1), preview: url, size: file.size });
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function addFiles(files: FileList | File[] | null | undefined) {
  if (!files) return;
  for (const f of Array.from(files)) {
    if (shots.value.length >= 6) {
      useToast().info("Up to 6 screenshots");
      break;
    }
    const s = await readFile(f);
    if (s) shots.value.push(s);
  }
}

function onDrop(e: DragEvent) {
  dragging.value = false;
  addFiles(e.dataTransfer?.files);
}
function onPaste(e: ClipboardEvent) {
  if (!open.value || busy.value || result.value) return;
  const files = Array.from(e.clipboardData?.items ?? [])
    .filter((i) => i.kind === "file")
    .map((i) => i.getAsFile())
    .filter((f): f is File => !!f);
  if (files.length) {
    e.preventDefault();
    addFiles(files);
  }
}
onMounted(() => window.addEventListener("paste", onPaste));
onBeforeUnmount(() => {
  window.removeEventListener("paste", onPaste);
  if (timer) clearInterval(timer);
});

async function generate() {
  if (!canGenerate.value) return;
  busy.value = true;
  error.value = null;
  saved.value = false;
  step.value = 0;
  timer = setInterval(() => {
    if (step.value < steps.value.length - 1) step.value++;
  }, 6500);
  try {
    result.value = await api("/api/ai/theme", {
      method: "POST",
      toast: false,
      body: {
        prompt: prompt.value.trim() || undefined,
        repo: repo.value.trim() || undefined,
        url: site.value.trim() || undefined,
        images: shots.value.map((s) => ({ data: s.data, mime: s.mime })),
        base: tweak.value && props.base ? props.base : undefined,
        formTitle: props.formTitle,
      },
    });
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
    if (timer) clearInterval(timer);
    timer = null;
  }
}

function sourceList() {
  const from = [...(result.value?.sources ?? [])];
  if (shots.value.length) from.push(`${shots.value.length} screenshot${shots.value.length === 1 ? "" : "s"}`);
  if (prompt.value.trim() && !from.length) from.push("description");
  return from;
}

function apply() {
  if (!result.value) return;
  emit("apply", result.value.theme, { from: sourceList() });
  open.value = false;
}

async function saveToLibrary() {
  if (!result.value) return;
  saving.value = true;
  try {
    await api("/api/themes", { method: "POST", body: { name: result.value.theme.name, theme: result.value.theme, source: { ai: true, from: sourceList(), prompt: prompt.value.trim().slice(0, 300) } } });
    saved.value = true;
    useToast().success("Saved to your themes");
  } finally {
    saving.value = false;
  }
}

function again() {
  result.value = null;
  error.value = null;
}

watch(open, (v) => {
  if (v) {
    tweak.value = !!props.base && props.base.name !== "Default";
    error.value = null;
  }
});
</script>

<template>
  <UiModal v-model:open="open" title="Design a theme with AI" :width="720" :dismissable="!busy">
    <div v-if="meta && !meta.ai" class="ai-off">
      <div class="ai-off-icon">✦</div>
      <h3>AI isn't set up on this instance</h3>
      <p class="text-2">The designer uses Claude. Whoever runs this instance can turn it on by setting <code>ANTHROPIC_API_KEY</code> (and optionally <code>AI_MODEL</code>) and restarting. Until then, you can start from a preset and fine-tune everything by hand.</p>
    </div>

    <!-- working -->
    <div v-else-if="busy" class="ai-busy" aria-live="polite">
      <div class="ai-orb" aria-hidden="true"><span /><span /><span /></div>
      <h3>{{ steps[step] }}</h3>
      <p class="muted small">This usually takes 20–90 seconds. Keep this open.</p>
      <ol class="ai-steps">
        <li v-for="(s, i) in steps" :key="s" :class="{ done: i < step, now: i === step }">{{ s.replace("…", "") }}</li>
      </ol>
    </div>

    <!-- result -->
    <div v-else-if="result" class="stack">
      <DesignThemeSwatch :theme="result.theme" :title="formTitle || result.theme.name" :height="300" class="ai-result-swatch" />
      <div class="row row-wrap">
        <strong>{{ result.theme.name }}</strong>
        <span v-for="s in result.sources" :key="s" class="badge tone-purple">{{ s }}</span>
        <span v-if="result.usedImages" class="badge tone-blue">looked at {{ result.usedImages }} image{{ result.usedImages === 1 ? "" : "s" }}</span>
        <span class="badge">{{ result.theme.layout.mode }} layout</span>
        <span class="badge">{{ result.theme.typography.headingFont }}</span>
        <span v-if="result.theme.customCss" class="badge tone-orange">custom CSS</span>
      </div>
      <p class="muted small">Applying it changes the draft only. You can fine-tune every setting afterwards, and nothing goes live until you publish.</p>
    </div>

    <!-- inputs -->
    <div v-else class="stack stack-lg">
      <div class="field">
        <label for="ai-prompt">Describe the look</label>
        <textarea id="ai-prompt" v-model="prompt" class="textarea" rows="3" maxlength="4000" placeholder="e.g. Feels like our hackathon site: dark, neon green terminal vibes, chunky monospace headings…" />
        <div class="row row-wrap" style="gap: 6px">
          <button v-for="ex in EXAMPLES" :key="ex.label" type="button" class="chip" @click="ex.run()">{{ ex.label }}</button>
        </div>
      </div>

      <div class="ai-grid">
        <div class="field">
          <label for="ai-repo">GitHub repo</label>
          <input id="ai-repo" v-model="repo" class="input" placeholder="hackclub/disposition" spellcheck="false" />
          <span class="field-hint">Reads its CSS, components, fonts and images. Public repos only.</span>
        </div>
        <div class="field">
          <label for="ai-site">Website</label>
          <input id="ai-site" v-model="site" class="input" placeholder="https://hackclub.com" spellcheck="false" />
          <span class="field-hint">Reads the page and its stylesheets.</span>
        </div>
      </div>

      <div class="field">
        <span class="field-label">Screenshots</span>
        <div
          class="ai-drop"
          :class="{ dragging }"
          role="button"
          tabindex="0"
          @click="fileInput?.click()"
          @keydown.enter.prevent="fileInput?.click()"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="onDrop"
        >
          <template v-if="!shots.length">
            <strong>Drop screenshots here</strong>
            <span class="muted small">or click to choose, or paste with ⌘V / Ctrl+V. Up to 6 images, 5 MB each.</span>
          </template>
          <div v-else class="ai-shots" @click.stop>
            <figure v-for="s in shots" :key="s.id" class="ai-shot">
              <img :src="s.preview" :alt="s.name" />
              <button type="button" class="ai-shot-x" :aria-label="`Remove ${s.name}`" @click="shots = shots.filter((x) => x.id !== s.id)">✕</button>
            </figure>
            <button v-if="shots.length < 6" type="button" class="ai-shot-add" @click="fileInput?.click()">＋</button>
          </div>
        </div>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden @change="addFiles(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
      </div>

      <UiSwitch v-if="base" v-model="tweak" label="Tweak the current theme" hint="Keep what's there and change what you asked for, instead of starting fresh." />
    </div>

    <p v-if="error" class="ai-error" role="alert">{{ error }}</p>

    <template v-if="meta?.ai && !busy" #footer>
      <template v-if="result">
        <button class="btn" @click="again">Try again</button>
        <button v-if="showSave" class="btn" :disabled="saving || saved" @click="saveToLibrary">{{ saved ? "Saved ✓" : "Save to library" }}</button>
        <button class="btn btn-primary" @click="apply">{{ applyLabel }}</button>
      </template>
      <template v-else>
        <button class="btn" @click="open = false">Cancel</button>
        <button class="btn btn-primary" :disabled="!canGenerate" @click="generate">✦ Generate theme</button>
      </template>
    </template>
  </UiModal>
</template>

<style>
.chip {
  border: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 99px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
  color: var(--text-2);
}
.chip:hover {
  background: var(--surface-3);
  color: var(--text);
}
.ai-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
@media (max-width: 600px) {
  .ai-grid {
    grid-template-columns: 1fr;
  }
}
.ai-drop {
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius);
  padding: 18px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
  cursor: pointer;
  background: var(--surface-2);
  transition:
    border-color 0.12s,
    background 0.12s;
}
.ai-drop:hover,
.ai-drop.dragging {
  border-color: var(--focus);
  background: #eef5fc;
}
.ai-shots {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  cursor: default;
}
.ai-shot {
  position: relative;
  margin: 0;
  width: 92px;
  height: 64px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--surface);
}
.ai-shot img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ai-shot-x {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 0;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 10px;
  cursor: pointer;
}
.ai-shot-add {
  width: 64px;
  height: 64px;
  border-radius: 8px;
  border: 1.5px dashed var(--border-strong);
  background: var(--surface);
  font-size: 20px;
  color: var(--muted);
  cursor: pointer;
}
.ai-busy {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 24px 0 8px;
}
.ai-orb {
  position: relative;
  width: 72px;
  height: 72px;
  margin-bottom: 8px;
}
.ai-orb span {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  mix-blend-mode: multiply;
  filter: blur(2px);
  animation: ai-orb 2.4s ease-in-out infinite;
}
.ai-orb span:nth-child(1) {
  background: var(--red);
}
.ai-orb span:nth-child(2) {
  background: var(--orange);
  animation-delay: -0.8s;
}
.ai-orb span:nth-child(3) {
  background: var(--purple);
  animation-delay: -1.6s;
}
@keyframes ai-orb {
  0%,
  100% {
    transform: translate(0, 0) scale(0.7);
  }
  33% {
    transform: translate(10px, -6px) scale(0.85);
  }
  66% {
    transform: translate(-8px, 8px) scale(0.75);
  }
}
.ai-steps {
  list-style: none;
  padding: 0;
  margin: 12px 0 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
  text-align: left;
}
.ai-steps li::before {
  content: "○ ";
}
.ai-steps li.done {
  color: var(--success);
}
.ai-steps li.done::before {
  content: "✓ ";
}
.ai-steps li.now {
  color: var(--text);
  font-weight: 600;
}
.ai-steps li.now::before {
  content: "● ";
  color: var(--accent);
}
.ai-result-swatch {
  border-radius: var(--radius);
  border: 1px solid var(--border);
}
.ai-error {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fdecef;
  color: #b4213a;
  font-size: 13px;
}
.ai-off {
  text-align: center;
  padding: 16px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.ai-off-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: #fff;
  background: linear-gradient(135deg, var(--purple), var(--red));
}
.ai-off p {
  max-width: 480px;
}
</style>
