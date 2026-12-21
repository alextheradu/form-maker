<script setup lang="ts">
// Design: every theme setting on the left, a live preview on the right. Changes autosave to the draft.
import type { Theme, LayoutMode } from "#shared/theme/schema";
import { DEFAULT_THEME, FONT_CHOICES, sanitizeTheme } from "#shared/theme/schema";
import { HACK_CLUB_COLORS, PRESETS } from "#shared/theme/presets";
import type { RunForm } from "~/components/form/Run.vue";

const ctx = useFormAdmin();
const { form } = ctx;
const { confirm } = useConfirm();
const toast = useToast();
const t = computed(() => form.value!.theme);

// ---------- applying whole themes ----------
function applyTheme(next: Theme, label: string) {
  const before = structuredClone(toRaw(form.value!.theme));
  form.value!.theme = sanitizeTheme(structuredClone(toRaw(next)));
  toast.success(`Applied ${label}`, { action: { label: "Undo", run: () => (form.value!.theme = before) } });
}
async function reset() {
  if (await confirm({ title: "Reset the design?", body: "Everything goes back to the default theme. Your questions aren't touched.", confirm: "Reset", danger: true })) applyTheme(DEFAULT_THEME, "the default theme");
}

type Saved = { id: string; name: string; theme: Theme; source: Record<string, unknown> };
const saved = ref<Saved[]>([]);
const loadSaved = async () => (saved.value = await api<Saved[]>("/api/themes", { toast: false }).catch(() => []));
onMounted(loadSaved);
async function saveCurrent() {
  const name = await confirm({ title: "Save this theme", body: "Saved themes show up here for every form, and on the Themes page.", confirm: "Save", input: { label: "Name", value: t.value.name === "Default" ? form.value!.title : t.value.name } });
  if (typeof name !== "string" || !name.trim()) return;
  await api("/api/themes", { method: "POST", body: { name: name.trim(), theme: t.value, source: { from: `form:${form.value!.slug}` } } });
  toast.success("Saved to your themes");
  loadSaved();
}
const ai = ref(false);
function onAi(theme: Theme) {
  applyTheme(theme, "the AI theme");
  ai.value = false;
}

// ---------- preview ----------
const device = ref<"desktop" | "mobile">("desktop");
const previewView = ref<string>("live");
const restart = ref(0);
const runForm = computed<RunForm>(() => {
  const f = form.value!;
  return {
    id: f.id,
    slug: f.slug,
    title: f.title,
    description: f.description,
    definition: f.definition,
    theme: f.theme,
    settings: { showProgress: f.settings.showProgress, allowBack: f.settings.allowBack, saveDrafts: false, captcha: false, labels: f.settings.labels, confirmation: f.settings.confirmation },
    versionId: null,
  };
});
const views = computed(() => {
  const d = form.value!.definition;
  const out = [{ value: "live", label: "Try it (from the start)" }];
  if (d.welcome?.enabled) out.push({ value: "welcome", label: "Welcome screen" });
  d.pages.forEach((p, i) => out.push({ value: `page:${p.id}`, label: `Page ${i + 1}${p.title ? ` · ${p.title}` : ""}` }));
  (d.endings ?? []).forEach((e) => out.push({ value: `end:${e.id}`, label: `Ending · ${e.title}` }));
  if (!d.endings?.length) out.push({ value: "end:", label: "Thank-you screen" });
  return out;
});
const view = computed(() => {
  const v = previewView.value;
  if (v === "welcome") return { kind: "welcome" as const };
  if (v.startsWith("page:")) return { kind: "page" as const, pageId: v.slice(5) };
  if (v.startsWith("end:")) return { kind: "ending" as const, endingId: v.slice(4) || null };
  return null;
});
watch(views, (vs) => {
  if (!vs.some((v) => v.value === previewView.value)) previewView.value = "live";
});

// ---------- controls ----------
const MODES: { value: LayoutMode; label: string; hint: string }[] = [
  { value: "classic", label: "Classic", hint: "A card on a background" },
  { value: "focus", label: "One at a time", hint: "Big type, one question per screen" },
  { value: "split", label: "Split", hint: "Content beside an image" },
  { value: "minimal", label: "Minimal", hint: "No card, just the form" },
  { value: "chat", label: "Chat", hint: "Questions as messages" },
];
const COLOR_FIELDS: { key: keyof Theme["colors"]; label: string }[] = [
  { key: "primary", label: "Accent" },
  { key: "onPrimary", label: "Text on accent" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "card", label: "Card" },
  { key: "cardBorder", label: "Card border" },
  { key: "inputBg", label: "Input background" },
  { key: "inputBorder", label: "Input border" },
  { key: "inputText", label: "Input text" },
  { key: "error", label: "Errors" },
  { key: "success", label: "Success" },
];
const PALETTE = Object.entries(HACK_CLUB_COLORS);
const CHROMES: { value: Theme["chrome"]["kind"]; label: string }[] = [
  { value: "none", label: "None" },
  { value: "window", label: "App window" },
  { value: "window-retro", label: "Retro window" },
  { value: "terminal", label: "Terminal" },
  { value: "browser", label: "Browser" },
  { value: "paper", label: "Paper stack" },
  { value: "sticker", label: "Sticker" },
];
function setScheme(s: "light" | "dark") {
  const c = t.value.colors;
  t.value.colorScheme = s;
  if (s === "dark") Object.assign(c, { text: "#f4f4f5", muted: "#a1a1aa", card: "#18181b", cardBorder: "#27272a", inputBg: "#09090b", inputBorder: "#3f3f46", inputText: "#f4f4f5" });
  else Object.assign(c, { text: "#1f2d3d", muted: "#6b7280", card: "#ffffff", cardBorder: "#e0e6ed", inputBg: "#ffffff", inputBorder: "#d1d5db", inputText: "#1f2d3d" });
  if (t.value.background.type === "solid") t.value.background.color = s === "dark" ? "#0b0b0f" : "#f4f4f6";
}
function addStop() {
  const stops = t.value.background.gradient.stops;
  if (stops.length >= 8) return;
  stops.push({ color: t.value.colors.primary, at: 100 });
  stops.sort((a, b) => a.at - b.at);
}
function addAnimColor() {
  if (t.value.background.animated.colors.length < 4) t.value.background.animated.colors.push(t.value.colors.primary);
}
function addFont() {
  t.value.typography.customFonts.push({ family: "My Font", url: "", weight: 400, style: "normal" });
}
const imageUrl = computed({ get: () => t.value.background.image.url || undefined, set: (v) => (t.value.background.image.url = v ?? "") });
const logo = computed({ get: () => t.value.branding.logo || undefined, set: (v) => (t.value.branding.logo = v ?? "") });
const cover = computed({ get: () => t.value.branding.cover || undefined, set: (v) => (t.value.branding.cover = v ?? "") });
const CSS_CLASSES = ".fw-root .fw-bg .fw-card .fw-card-inner .fw-chrome-bar .fw-chrome-title .fw-header .fw-title .fw-description .fw-page-title .fw-field .fw-label .fw-help .fw-input .fw-choice .fw-choice[data-selected] .fw-btn .fw-btn-primary .fw-btn-secondary .fw-progress-fill .fw-ending .fw-error".split(" ");
</script>

<template>
  <div v-if="form" class="design">
    <aside class="d-controls" aria-label="Design controls">
      <div class="d-head">
        <input v-model="t.name" class="input input-sm" aria-label="Theme name" style="font-weight: 600" />
        <UiMenu label="Theme actions">
          <button @click="saveCurrent">Save as a theme</button>
          <button class="danger" @click="reset">Reset to default</button>
        </UiMenu>
      </div>
      <div class="d-scroll">
        <button class="d-ai" @click="ai = true">
          <span class="d-ai-icon" aria-hidden="true">✦</span>
          <span class="stack" style="gap: 0; text-align: left">
            <strong>Design with AI</strong>
            <span class="small">From a GitHub repo, a website, screenshots or a description</span>
          </span>
        </button>

        <BuilderSection title="Presets" :open="false">
          <div class="d-swatches">
            <button v-for="p in PRESETS" :key="p.key" class="d-swatch" :title="p.theme.name" @click="applyTheme(p.theme, p.theme.name)">
              <DesignThemeSwatch :theme="p.theme" :height="86" />
              <span class="small ellipsis">{{ p.theme.name }}</span>
            </button>
          </div>
        </BuilderSection>

        <BuilderSection title="Your themes" :open="false" :hint="saved.length ? String(saved.length) : ''">
          <div v-if="saved.length" class="d-swatches">
            <button v-for="s in saved" :key="s.id" class="d-swatch" :title="s.name" @click="applyTheme(s.theme, s.name)">
              <DesignThemeSwatch :theme="s.theme" :height="86" />
              <span class="small ellipsis">{{ s.name }}</span>
            </button>
          </div>
          <p v-else class="muted small">Nothing saved yet.</p>
          <button class="btn btn-sm" style="align-self: flex-start" @click="saveCurrent">Save the current theme</button>
        </BuilderSection>

        <BuilderSection title="Layout">
          <div class="d-modes">
            <button v-for="m in MODES" :key="m.value" class="d-mode" :aria-pressed="t.layout.mode === m.value" :title="m.hint" @click="t.layout.mode = m.value">
              <span class="d-mode-art" :class="`art-${m.value}`"><i /><i /><i /></span>
              <span class="small">{{ m.label }}</span>
            </button>
          </div>
          <BuilderRange v-model="t.layout.width" label="Content width" :min="380" :max="1100" :step="10" unit="px" />
          <div class="bgrid">
            <div class="field"><label>Text align</label><UiSeg v-model="t.layout.align" :options="[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }]" /></div>
            <div class="field"><label>Vertical</label><UiSeg v-model="t.layout.verticalAlign" :options="[{ value: 'top', label: 'Top' }, { value: 'center', label: 'Middle' }]" /></div>
          </div>
          <div class="field"><label>Spacing</label><UiSeg v-model="t.layout.density" :options="[{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }, { value: 'spacious', label: 'Spacious' }]" /></div>
          <template v-if="t.layout.mode === 'split'">
            <div class="field"><label>Image panel</label><UiSeg v-model="t.layout.splitSide" :options="[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]" /></div>
            <BuilderRange v-model="t.layout.splitWidth" label="Panel width" :min="20" :max="70" unit="%" />
            <span class="field-hint">The panel shows each page's image, else the background image, else your accent color.</span>
          </template>
          <div class="field"><label>Labels</label><UiSeg v-model="t.layout.labelPosition" :options="[{ value: 'top', label: 'Above inputs' }, { value: 'left', label: 'Beside inputs' }]" /></div>
          <div class="field">
            <label>Page transition</label>
            <select v-model="t.layout.transition" class="select select-sm">
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="rise">Rise</option>
              <option value="slide">Slide</option>
              <option value="scale">Scale</option>
            </select>
          </div>
          <UiSwitch v-model="t.layout.questionNumbers" label="Number the questions" />
        </BuilderSection>

        <BuilderSection title="Background">
          <UiSeg
            v-model="t.background.type"
            :options="[
              { value: 'solid', label: 'Color' },
              { value: 'gradient', label: 'Gradient' },
              { value: 'image', label: 'Image' },
              { value: 'pattern', label: 'Pattern' },
              { value: 'animated', label: 'Animated' },
            ]"
          />
          <UiColor v-model="t.background.color" label="Base color" />
          <template v-if="t.background.type === 'gradient'">
            <div class="bgrid">
              <div class="field">
                <label>Kind</label>
                <select v-model="t.background.gradient.kind" class="select select-sm">
                  <option value="linear">Linear</option>
                  <option value="radial">Radial</option>
                  <option value="conic">Conic</option>
                </select>
              </div>
              <BuilderRange v-if="t.background.gradient.kind !== 'radial'" v-model="t.background.gradient.angle" label="Angle" :min="0" :max="360" unit="°" />
            </div>
            <div class="d-stops-preview" :style="{ background: `linear-gradient(90deg, ${t.background.gradient.stops.map((s) => `${s.color} ${s.at}%`).join(', ')})` }" />
            <div v-for="(s, i) in t.background.gradient.stops" :key="i" class="row">
              <UiColor v-model="s.color" class="grow" />
              <input v-model.number="s.at" type="range" min="0" max="100" style="width: 90px; accent-color: var(--accent)" :aria-label="`Stop ${i + 1} position`" />
              <button class="btn btn-ghost btn-sm btn-icon" :disabled="t.background.gradient.stops.length <= 2" aria-label="Remove stop" @click="t.background.gradient.stops.splice(i, 1)">✕</button>
            </div>
            <button class="btn btn-sm" style="align-self: flex-start" :disabled="t.background.gradient.stops.length >= 8" @click="addStop">+ Add color</button>
          </template>
          <template v-if="t.background.type === 'image'">
            <BuilderImageInput v-model="imageUrl" label="Image" />
            <div class="bgrid">
              <div class="field">
                <label>Fit</label>
                <select v-model="t.background.image.size" class="select select-sm">
                  <option value="cover">Cover</option>
                  <option value="contain">Contain</option>
                  <option value="repeat">Tile</option>
                  <option value="auto">Original size</option>
                </select>
              </div>
              <div class="field">
                <label>Position</label>
                <select v-model="t.background.image.position" class="select select-sm">
                  <option v-for="p in ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right']" :key="p" :value="p">{{ p }}</option>
                </select>
              </div>
            </div>
            <BuilderRange v-model="t.background.image.blur" label="Blur" :min="0" :max="40" unit="px" />
            <UiSwitch v-model="t.background.image.fixed" label="Stays put while scrolling" />
          </template>
          <template v-if="t.background.type === 'pattern'">
            <div class="field">
              <label>Pattern</label>
              <select v-model="t.background.pattern.kind" class="select select-sm">
                <option v-for="k in ['dots', 'grid', 'lines', 'diagonal', 'checker', 'cross', 'waves', 'noise']" :key="k" :value="k">{{ k }}</option>
              </select>
            </div>
            <UiColor v-model="t.background.pattern.color" label="Pattern color" />
            <BuilderRange v-model="t.background.pattern.size" label="Size" :min="4" :max="120" unit="px" />
            <BuilderRange v-model="t.background.pattern.opacity" label="Opacity" :min="0" :max="1" :step="0.05" />
          </template>
          <template v-if="t.background.type === 'animated'">
            <div class="field">
              <label>Effect</label>
              <UiSeg v-model="t.background.animated.kind" :options="[{ value: 'gradient', label: 'Gradient' }, { value: 'aurora', label: 'Aurora' }, { value: 'blobs', label: 'Blobs' }, { value: 'stars', label: 'Stars' }]" />
            </div>
            <div v-for="(_c, i) in t.background.animated.colors" :key="i" class="row">
              <UiColor v-model="t.background.animated.colors[i]!" class="grow" />
              <button class="btn btn-ghost btn-sm btn-icon" :disabled="t.background.animated.colors.length <= 2" aria-label="Remove color" @click="t.background.animated.colors.splice(i, 1)">✕</button>
            </div>
            <button class="btn btn-sm" style="align-self: flex-start" :disabled="t.background.animated.colors.length >= 4" @click="addAnimColor">+ Add color</button>
            <BuilderRange v-model="t.background.animated.speed" label="Loop length" :min="4" :max="60" unit="s" />
          </template>
          <template v-if="t.background.type !== 'solid'">
            <UiColor v-model="t.background.overlay.color" label="Overlay" />
            <BuilderRange v-model="t.background.overlay.opacity" label="Overlay opacity" :min="0" :max="1" :step="0.05" />
          </template>
        </BuilderSection>

        <BuilderSection title="Colors">
          <div class="field">
            <label>Scheme</label>
            <UiSeg :model-value="t.colorScheme" :options="[{ value: 'light', label: '☀ Light' }, { value: 'dark', label: '☾ Dark' }]" @update:model-value="setScheme($event)" />
            <span class="field-hint">Switching resets text, card and input colors for that scheme.</span>
          </div>
          <div class="field">
            <label>Hack Club accent</label>
            <div class="d-palette">
              <button v-for="[name, hex] in PALETTE.slice(0, 7)" :key="name" :title="name" :style="{ background: hex }" :aria-label="`Use ${name}`" @click="t.colors.primary = hex" />
            </div>
          </div>
          <div class="bgrid">
            <UiColor v-for="c in COLOR_FIELDS" :key="c.key" v-model="t.colors[c.key]" :label="c.label" />
          </div>
        </BuilderSection>

        <BuilderSection title="Typography">
          <datalist id="fw-fonts"><option v-for="f in FONT_CHOICES" :key="f" :value="f" /></datalist>
          <div class="bgrid">
            <div class="field"><label>Headings</label><input v-model.lazy="t.typography.headingFont" class="input input-sm" list="fw-fonts" /></div>
            <div class="field"><label>Body</label><input v-model.lazy="t.typography.bodyFont" class="input input-sm" list="fw-fonts" /></div>
          </div>
          <span class="field-hint">Any Google Fonts family works, or add your own file below.</span>
          <BuilderRange v-model="t.typography.baseSize" label="Text size" :min="12" :max="22" unit="px" />
          <BuilderRange v-model="t.typography.headingScale" label="Heading size" :min="1" :max="3.5" :step="0.05" unit="×" />
          <div class="bgrid">
            <div class="field">
              <label>Heading weight</label>
              <select v-model.number="t.typography.headingWeight" class="select select-sm">
                <option v-for="w in [300, 400, 500, 600, 700, 800, 900]" :key="w" :value="w">{{ w }}</option>
              </select>
            </div>
            <div class="field">
              <label>Heading case</label>
              <select v-model="t.typography.headingTransform" class="select select-sm">
                <option value="none">As written</option>
                <option value="uppercase">UPPERCASE</option>
                <option value="lowercase">lowercase</option>
              </select>
            </div>
          </div>
          <BuilderRange v-model="t.typography.letterSpacing" label="Letter spacing" :min="-0.05" :max="0.2" :step="0.005" unit="em" />
          <div class="field-label">Font files</div>
          <div v-for="(cf, i) in t.typography.customFonts" :key="i" class="jump">
            <div class="row">
              <input v-model.lazy="cf.family" class="input input-sm grow" aria-label="Family name" placeholder="Family name" />
              <select v-model.number="cf.weight" class="select select-sm" style="width: 80px" aria-label="Weight">
                <option v-for="w in [100, 200, 300, 400, 500, 600, 700, 800, 900]" :key="w" :value="w">{{ w }}</option>
              </select>
              <button class="btn btn-ghost btn-sm btn-icon" aria-label="Remove font" @click="t.typography.customFonts.splice(i, 1)">✕</button>
            </div>
            <BuilderImageInput :model-value="cf.url || undefined" font placeholder="https://…/font.woff2" @update:model-value="cf.url = $event ?? ''" />
          </div>
          <button class="btn btn-sm" style="align-self: flex-start" :disabled="t.typography.customFonts.length >= 8" @click="addFont">+ Add a font file</button>
        </BuilderSection>

        <BuilderSection title="Card and shapes">
          <BuilderRange v-model="t.shape.cardRadius" label="Card corners" :min="0" :max="48" unit="px" />
          <BuilderRange v-model="t.shape.inputRadius" label="Input corners" :min="0" :max="32" unit="px" />
          <BuilderRange v-model="t.shape.buttonRadius" label="Button corners" :min="0" :max="40" unit="px" />
          <BuilderRange v-model="t.shape.borderWidth" label="Borders" :min="0" :max="6" unit="px" />
          <div class="bgrid">
            <div class="field">
              <label>Border style</label>
              <select v-model="t.shape.cardBorderStyle" class="select select-sm">
                <option v-for="s in ['solid', 'dashed', 'dotted', 'double']" :key="s" :value="s">{{ s }}</option>
              </select>
            </div>
            <div class="field">
              <label>Shadow</label>
              <select v-model="t.shape.cardShadow" class="select select-sm">
                <option value="none">None</option>
                <option value="sm">Small</option>
                <option value="md">Medium</option>
                <option value="lg">Large</option>
                <option value="xl">Huge</option>
                <option value="hard">Hard (retro)</option>
                <option value="glow">Glow</option>
              </select>
            </div>
          </div>
          <BuilderRange v-model="t.shape.cardPadding" label="Card padding" :min="8" :max="96" unit="px" />
          <BuilderRange v-model="t.shape.cardOpacity" label="Card opacity" :min="0" :max="1" :step="0.02" />
          <BuilderRange v-model="t.shape.cardBlur" label="Glass blur" :min="0" :max="40" unit="px" />
          <span class="field-hint">Lower the opacity and add blur for frosted glass.</span>
        </BuilderSection>

        <BuilderSection title="Inputs and buttons">
          <div class="field"><label>Inputs</label><UiSeg v-model="t.inputs.style" :options="[{ value: 'outlined', label: 'Outlined' }, { value: 'filled', label: 'Filled' }, { value: 'underlined', label: 'Underlined' }, { value: 'soft', label: 'Soft' }]" /></div>
          <div class="field"><label>Size</label><UiSeg v-model="t.inputs.size" :options="[{ value: 'sm', label: 'Small' }, { value: 'md', label: 'Medium' }, { value: 'lg', label: 'Large' }]" /></div>
          <div class="field"><label>Choices</label><UiSeg v-model="t.inputs.choiceStyle" :options="[{ value: 'list', label: 'List' }, { value: 'buttons', label: 'Buttons' }, { value: 'cards', label: 'Cards' }, { value: 'pills', label: 'Pills' }]" /></div>
          <span class="field-hint">Each question can override its choice style.</span>
          <div class="field"><label>Buttons</label><UiSeg v-model="t.buttons.style" :options="[{ value: 'filled', label: 'Filled' }, { value: 'outline', label: 'Outline' }, { value: 'soft', label: 'Soft' }, { value: 'ghost', label: 'Ghost' }, { value: 'gradient', label: 'Gradient' }]" /></div>
          <div class="field"><label>Button position</label><UiSeg v-model="t.buttons.align" :options="[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }, { value: 'stretch', label: 'Full width' }]" /></div>
          <div class="field"><label>Button shadow</label><UiSeg v-model="t.buttons.shadow" :options="[{ value: 'none', label: 'None' }, { value: 'soft', label: 'Soft' }, { value: 'hard', label: 'Hard' }]" /></div>
          <UiSwitch v-model="t.buttons.uppercase" label="Uppercase buttons" />
        </BuilderSection>

        <BuilderSection title="Window chrome" :open="t.chrome.kind !== 'none'">
          <div class="d-chromes">
            <button v-for="c in CHROMES" :key="c.value" class="d-chrome" :aria-pressed="t.chrome.kind === c.value" @click="t.chrome.kind = c.value">
              <span class="d-chrome-art" :class="`chrome-${c.value}`"><b /></span>
              <span class="small">{{ c.label }}</span>
            </button>
          </div>
          <template v-if="['window', 'window-retro', 'terminal', 'browser'].includes(t.chrome.kind)">
            <div class="field"><label>Title bar text</label><input v-model="t.chrome.title" class="input input-sm" :placeholder="form.title" /></div>
            <div class="bgrid">
              <UiColor v-model="t.chrome.barColor" label="Bar" />
              <UiColor v-model="t.chrome.barText" label="Bar text" />
            </div>
          </template>
        </BuilderSection>

        <BuilderSection title="Progress">
          <div class="field"><label>Style</label><UiSeg v-model="t.progress.kind" :options="[{ value: 'bar', label: 'Bar' }, { value: 'steps', label: 'Steps' }, { value: 'dots', label: 'Dots' }, { value: 'fraction', label: '2 / 5' }, { value: 'none', label: 'None' }]" /></div>
          <div class="field"><label>Where</label><UiSeg v-model="t.progress.position" :options="[{ value: 'top', label: 'Top of screen' }, { value: 'card', label: 'In the card' }, { value: 'bottom', label: 'Under buttons' }]" /></div>
          <span class="field-hint">Shows on forms with more than one page. Turn it off for a form in Settings.</span>
        </BuilderSection>

        <BuilderSection title="Logo and cover" :open="!!(t.branding.logo || t.branding.cover)">
          <BuilderImageInput v-model="logo" label="Logo" />
          <template v-if="t.branding.logo">
            <BuilderRange v-model="t.branding.logoHeight" label="Logo height" :min="16" :max="160" unit="px" />
            <div class="field"><label>Logo position</label><UiSeg v-model="t.branding.logoPosition" :options="[{ value: 'top-left', label: 'Above, left' }, { value: 'top-center', label: 'Above, centered' }, { value: 'card', label: 'In the card' }]" /></div>
          </template>
          <BuilderImageInput v-model="cover" label="Cover banner" />
          <BuilderRange v-if="t.branding.cover" v-model="t.branding.coverHeight" label="Cover height" :min="40" :max="480" unit="px" />
          <UiSwitch v-model="t.branding.hideBadge" label="Hide the “Made with” link" />
        </BuilderSection>

        <BuilderSection title="Custom CSS" :open="!!t.customCss">
          <textarea v-model.lazy="t.customCss" class="textarea mono" rows="10" spellcheck="false" placeholder=".fw-card { border-image: … }" style="font-size: 12px" />
          <span class="field-hint">Scoped to this form; <code>body</code> and <code>:root</code> mean the form's page. No <code>@import</code> or scripts.</span>
          <div class="names"><code v-for="c in CSS_CLASSES" :key="c">{{ c }}</code></div>
        </BuilderSection>
      </div>
    </aside>

    <section class="b-canvas d-preview" aria-label="Preview">
      <div class="b-canvas-bar">
        <select v-model="previewView" class="select select-sm" style="width: auto; max-width: 280px" aria-label="What to preview">
          <option v-for="v in views" :key="v.value" :value="v.value">{{ v.label }}</option>
        </select>
        <button v-if="previewView === 'live'" class="btn btn-ghost btn-sm" @click="restart++">↺ Restart</button>
        <div class="grow" />
        <UiSeg v-model="device" :options="[{ value: 'desktop', label: '🖥 Desktop' }, { value: 'mobile', label: '📱 Phone' }]" />
      </div>
      <div class="b-stage">
        <div class="b-device" :class="device">
          <FormRun :key="`${previewView}-${restart}-${previewView.startsWith('end') ? JSON.stringify(form.definition.endings ?? []) : ''}`" :form="runForm" mode="static" contained :view="view" />
        </div>
      </div>
    </section>

    <DesignAiDesigner v-model:open="ai" :base="t" :form-title="form.title" @apply="onAi" />
  </div>
</template>

<style>
.design {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-height: 0;
}
.d-controls {
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.d-head {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}
.d-scroll {
  overflow-y: auto;
  flex: 1;
}
.d-ai {
  display: flex;
  align-items: center;
  gap: 12px;
  width: calc(100% - 24px);
  margin: 12px;
  padding: 12px;
  border: 0;
  border-radius: 12px;
  cursor: pointer;
  color: #fff;
  background: linear-gradient(135deg, #a633d6, #ec3750 60%, #ff8c37);
  box-shadow: 0 8px 20px -8px rgba(166, 51, 214, 0.6);
}
.d-ai:hover {
  filter: brightness(1.05);
}
.d-ai-icon {
  font-size: 22px;
}
.d-swatches {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.d-swatch {
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 4px 4px 6px;
  background: var(--surface);
  cursor: pointer;
  text-align: left;
  min-width: 0;
}
.d-swatch:hover {
  border-color: var(--accent);
}
.d-modes,
.d-chromes {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.d-mode,
.d-chrome {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 4px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--surface);
  cursor: pointer;
}
.d-mode[aria-pressed="true"],
.d-chrome[aria-pressed="true"] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.d-mode-art {
  width: 64px;
  height: 42px;
  border-radius: 5px;
  background: var(--surface-3);
  position: relative;
  overflow: hidden;
}
.d-mode-art i {
  position: absolute;
  display: block;
  border-radius: 2px;
}
.art-classic i:nth-child(1) {
  inset: 6px 12px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
}
.art-classic i:nth-child(2) {
  left: 17px;
  top: 11px;
  width: 22px;
  height: 3px;
  background: var(--accent);
}
.art-classic i:nth-child(3) {
  left: 17px;
  top: 18px;
  width: 30px;
  height: 6px;
  border: 1px solid #ccc;
}
.art-focus i:nth-child(1) {
  left: 12px;
  top: 12px;
  width: 40px;
  height: 4px;
  background: var(--text-2);
}
.art-focus i:nth-child(2) {
  left: 12px;
  top: 22px;
  width: 40px;
  height: 2px;
  background: #999;
}
.art-focus i:nth-child(3) {
  left: 12px;
  top: 29px;
  width: 12px;
  height: 6px;
  background: var(--accent);
}
.art-split i:nth-child(1) {
  left: 0;
  top: 0;
  bottom: 0;
  width: 26px;
  background: linear-gradient(160deg, var(--accent), var(--orange));
  border-radius: 0;
}
.art-split i:nth-child(2) {
  left: 32px;
  top: 11px;
  width: 24px;
  height: 3px;
  background: var(--text-2);
}
.art-split i:nth-child(3) {
  left: 32px;
  top: 19px;
  width: 26px;
  height: 6px;
  border: 1px solid #ccc;
}
.art-minimal {
  background: #fff !important;
  border: 1px solid var(--border);
}
.art-minimal i:nth-child(1) {
  left: 14px;
  top: 9px;
  width: 30px;
  height: 4px;
  background: var(--text-2);
}
.art-minimal i:nth-child(2) {
  left: 14px;
  top: 18px;
  width: 36px;
  height: 6px;
  border: 1px solid #ccc;
}
.art-minimal i:nth-child(3) {
  left: 14px;
  top: 29px;
  width: 12px;
  height: 5px;
  background: var(--accent);
}
.art-chat i:nth-child(1) {
  left: 6px;
  top: 6px;
  width: 30px;
  height: 8px;
  background: #fff;
  border-radius: 5px;
}
.art-chat i:nth-child(2) {
  right: 6px;
  top: 17px;
  width: 22px;
  height: 8px;
  background: var(--accent);
  border-radius: 5px;
}
.art-chat i:nth-child(3) {
  left: 6px;
  top: 28px;
  width: 34px;
  height: 8px;
  background: #fff;
  border-radius: 5px;
}
.d-chrome-art {
  width: 64px;
  height: 42px;
  border-radius: 5px;
  background: var(--surface-3);
  display: flex;
  padding: 6px 8px;
}
.d-chrome-art b {
  flex: 1;
  background: #fff;
  border-radius: 3px;
  position: relative;
  overflow: hidden;
}
.d-chrome-art b::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 7px;
}
.chrome-window b::before {
  background: #2d2d2d;
}
.chrome-window-retro b {
  border-radius: 0;
  box-shadow: inset -1px -1px 0 #666, inset 1px 1px 0 #fff;
  background: #c0c0c0;
}
.chrome-window-retro b::before {
  background: linear-gradient(90deg, #000080, #1084d0);
  margin: 1px;
}
.chrome-terminal b {
  background: #050805;
}
.chrome-terminal b::before {
  background: #1a3a22;
}
.chrome-browser b::before {
  background: #e5e7eb;
  height: 9px;
}
.chrome-paper b {
  box-shadow: 0 3px 0 -1px #eee, 0 3px 0 0 #ccc;
}
.chrome-sticker b {
  border: 2px solid #111;
  transform: rotate(-3deg);
  box-shadow: 3px 3px 0 #111;
}
.d-palette {
  display: flex;
  gap: 6px;
}
.d-palette button {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow: 0 0 0 1px var(--border-strong);
  cursor: pointer;
}
.d-stops-preview {
  height: 18px;
  border-radius: 6px;
  border: 1px solid var(--border);
}
/* The design preview is a plain preview: no builder outlines or badges. */
.d-preview .fw-builder .fw-field {
  outline: none !important;
  cursor: auto;
}
.d-preview .fw-builder .fw-field.fw-conditional::before {
  content: none;
}
@media (max-width: 860px) {
  .design {
    grid-template-columns: 1fr;
    height: auto;
  }
  .d-preview {
    height: 75vh;
  }
}
</style>
