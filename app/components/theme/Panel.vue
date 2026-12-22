<script setup lang="ts">
import { FONT_CHOICES, type Theme } from "#shared/theme/schema";
import { headerOf } from "#shared/theme/css";
import { PRESETS } from "#shared/theme/presets";

const theme = defineModel<Theme>({ required: true });
defineProps<{ formTitle?: string }>();

const aiOpen = ref(false);
const libraryOpen = ref(false);
type Saved = { id: string; name: string; theme: Theme };
const saved = ref<Saved[]>([]);
const loadSaved = async () => (saved.value = await api<Saved[]>("/api/themes", { toast: false }).catch(() => []));
onMounted(loadSaved);
/** Applying a theme keeps this form's own logo and cover unless the theme brings some. */
function apply(next: Theme) {
  const copy = JSON.parse(JSON.stringify(next)) as Theme;
  const { logo, cover } = theme.value.branding;
  if (!copy.branding.logo && logo.startsWith("/files/")) copy.branding.logo = logo;
  if (!copy.branding.cover && cover.startsWith("/files/")) copy.branding.cover = cover;
  theme.value = copy;
  libraryOpen.value = false;
}
const { prompt } = useConfirm();
async function save() {
  const name = await prompt({ title: "Save theme", confirm: "Save", input: { label: "Name", value: theme.value.name } });
  if (!name) return;
  await api("/api/themes", { method: "POST", body: { name, theme: { ...theme.value, name } } });
  notifySuccess("Saved to your themes");
  loadSaved();
}
async function removeSaved(id: string) {
  await api(`/api/themes/${id}`, { method: "DELETE" });
  saved.value = saved.value.filter((t) => t.id !== id);
}

// ---------- layouts ----------
type LayoutKey = "plain" | "card" | "left" | "right" | "behind" | "focus" | "chat";
const LAYOUTS: { key: LayoutKey; label: string }[] = [
  { key: "plain", label: "Plain" },
  { key: "card", label: "Card" },
  { key: "left", label: "Image left" },
  { key: "right", label: "Image right" },
  { key: "behind", label: "Image behind" },
  { key: "focus", label: "One at a time" },
  { key: "chat", label: "Chat" },
];
const layout = computed<LayoutKey>({
  get() {
    const { mode, splitSide } = theme.value.layout;
    if (mode === "split") return splitSide;
    if (mode === "focus" || mode === "chat") return mode;
    if (mode === "classic") return theme.value.background.type === "image" ? "behind" : "card";
    return "plain";
  },
  set(key) {
    const t = theme.value;
    if (key === "left" || key === "right") Object.assign(t.layout, { mode: "split", splitSide: key });
    else t.layout.mode = key === "plain" ? "minimal" : key === "focus" || key === "chat" ? key : "classic";
    if (key === "behind") t.background.type = "image";
    // A white card on a white page has no edge; tint the page so it reads as a card.
    if (key === "card" && t.background.type === "solid" && t.background.color.toLowerCase() === t.colors.card.toLowerCase()) t.background.color = t.colorScheme === "dark" ? "#09090b" : "#f4f4f5";
  },
});

const BACKGROUNDS = [
  { label: "Color", value: "solid" },
  { label: "Gradient", value: "gradient" },
  { label: "Image", value: "image" },
  { label: "Pattern", value: "pattern" },
  { label: "Animated", value: "animated" },
] as const;
const pick = <T extends string>(...pairs: [T, string][]) => pairs.map(([value, label]) => ({ value, label }));
const BANDS = pick(["plain", "Plain"], ["band", "Color band"]);
const CONTROLS = pick(["dots", "Dots"], ["symbols", "Symbols"], ["none", "None"]);
const TEXTURES = pick(["none", "None"], ["stripes", "Stripes"], ["grid", "Grid"], ["dots", "Dots"]);
const fonts = computed(() => [...new Set([theme.value.typography.headingFont, theme.value.typography.bodyFont, ...theme.value.typography.customFonts.map((f) => f.family), ...FONT_CHOICES])]);
const media = (get: () => string, set: (v: string) => void) => computed({ get: () => get() || undefined, set: (v) => set(v ?? "") });
const bgImage = media(() => theme.value.background.image.url, (v) => (theme.value.background.image.url = v));
const logo = media(() => theme.value.branding.logo, (v) => (theme.value.branding.logo = v));
const cover = media(() => theme.value.branding.cover, (v) => (theme.value.branding.cover = v));

const header = computed(() => headerOf(theme.value));
const setHeader = (patch: Partial<Theme["header"]>) => (theme.value.header = { ...header.value, ...patch });

const fontPicker = useTemplateRef("fontPicker");
async function uploadFont(file: File | undefined) {
  if (!file) return;
  const url = await uploadAsset(file).catch(() => null);
  if (!url) return;
  const family = file.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9 _-]/g, " ").trim().slice(0, 60) || "Custom font";
  theme.value.typography.customFonts.push({ family, url, weight: 400, style: "normal" });
  theme.value.typography.headingFont = theme.value.typography.bodyFont = family;
}
</script>

<template>
  <div class="scroll-area h-full">
    <div class="grid gap-2 border-b border-default p-3">
      <button type="button" class="flex items-center gap-3 rounded-md border border-default p-2 text-left hover:bg-elevated/50 cursor-pointer" @click="libraryOpen = true">
        <span class="h-11 w-16 shrink-0 overflow-hidden rounded border border-default"><span class="block h-22 w-32 origin-top-left scale-50"><ThemeThumb :theme="theme" /></span></span>
        <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ theme.name }}</span><span class="text-xs text-muted">Browse themes</span></span>
        <UIcon name="i-lucide-chevron-right" class="size-4 text-dimmed" />
      </button>
      <div class="grid grid-cols-2 gap-2">
        <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-wand-sparkles" label="Design with AI" block @click="aiOpen = true" />
        <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-bookmark" label="Save theme" block @click="save" />
      </div>
    </div>

    <PanelSection title="Layout">
      <div class="grid grid-cols-3 gap-2">
        <button v-for="l in LAYOUTS" :key="l.key" type="button" class="grid gap-1 text-center text-[11px] text-muted cursor-pointer aria-pressed:text-primary aria-pressed:font-medium" :aria-pressed="layout === l.key" @click="layout = l.key">
          <span class="layout-icon" :class="[l.key, layout === l.key && 'on']"><i /><i /></span>{{ l.label }}
        </button>
      </div>
      <UFormField label="Width" :hint="`${theme.layout.width}px`"><USlider v-model="theme.layout.width" :min="400" :max="1100" :step="20" size="sm" /></UFormField>
      <UFormField v-if="theme.layout.mode === 'split'" label="Image width" :hint="`${theme.layout.splitWidth}%`"><USlider v-model="theme.layout.splitWidth" :min="20" :max="70" size="sm" /></UFormField>
      <div class="grid grid-cols-2 gap-3">
        <UFormField label="Align"><USelect v-model="theme.layout.align" :items="pick(['left', 'Left'], ['center', 'Center'])" /></UFormField>
        <UFormField label="Position"><USelect v-model="theme.layout.verticalAlign" :items="pick(['top', 'Top'], ['center', 'Middle'])" /></UFormField>
        <UFormField label="Spacing"><USelect v-model="theme.layout.density" :items="pick(['compact', 'Tight'], ['comfortable', 'Normal'], ['spacious', 'Roomy'])" /></UFormField>
        <UFormField label="Labels"><USelect v-model="theme.layout.labelPosition" :items="pick(['top', 'Above'], ['left', 'Beside'])" /></UFormField>
      </div>
      <PanelToggle v-model="theme.layout.questionNumbers" label="Number questions" />
    </PanelSection>

    <PanelSection title="Colors">
      <PanelColor v-model="theme.background.color" label="Background" />
      <PanelColor v-model="theme.colors.primary" label="Primary" />
      <PanelColor v-model="theme.colors.onPrimary" label="Button text" />
      <PanelColor v-model="theme.colors.text" label="Questions" />
      <PanelColor v-model="theme.colors.inputText" label="Answers" />
      <PanelColor v-model="theme.colors.muted" label="Captions" />
      <PanelColor v-model="theme.colors.inputBg" label="Field background" />
      <PanelColor v-model="theme.colors.inputBorder" label="Field border" />
      <PanelColor v-model="theme.colors.card" label="Card" />
      <PanelColor v-model="theme.colors.cardBorder" label="Card border" />
    </PanelSection>

    <PanelSection title="Background">
      <USelect v-model="theme.background.type" :items="[...BACKGROUNDS]" aria-label="Background type" />
      <PanelColor v-if="theme.background.type === 'solid'" v-model="theme.background.color" label="Color" />
      <template v-if="theme.background.type === 'gradient'">
        <PanelColor v-for="(_, i) in theme.background.gradient.stops" :key="i" v-model="theme.background.gradient.stops[i]!.color" :label="`Color ${i + 1}`" />
        <div class="flex gap-1.5">
          <UButton size="xs" color="neutral" variant="outline" label="Add color" :disabled="theme.background.gradient.stops.length >= 6" @click="theme.background.gradient.stops.push({ color: theme.colors.primary, at: 100 })" />
          <UButton size="xs" color="neutral" variant="ghost" label="Remove" :disabled="theme.background.gradient.stops.length <= 2" @click="theme.background.gradient.stops.pop()" />
        </div>
        <UFormField label="Shape"><USelect v-model="theme.background.gradient.kind" :items="pick(['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic'])" /></UFormField>
        <UFormField v-if="theme.background.gradient.kind !== 'radial'" label="Angle" :hint="`${theme.background.gradient.angle}°`"><USlider v-model="theme.background.gradient.angle" :min="0" :max="360" :step="5" size="sm" /></UFormField>
      </template>
      <template v-if="theme.background.type === 'image'">
        <PanelMedia v-model="bgImage" label="Image" />
        <UFormField label="Fit"><USelect v-model="theme.background.image.size" :items="pick(['cover', 'Fill the page'], ['contain', 'Show all of it'], ['repeat', 'Repeat'], ['auto', 'Original size'])" /></UFormField>
        <UFormField label="Blur" :hint="`${theme.background.image.blur}px`"><USlider v-model="theme.background.image.blur" :min="0" :max="40" size="sm" /></UFormField>
      </template>
      <template v-if="theme.background.type === 'pattern'">
        <UFormField label="Pattern"><USelect v-model="theme.background.pattern.kind" :items="pick(['dots', 'Dots'], ['grid', 'Grid'], ['lines', 'Lines'], ['diagonal', 'Diagonal'], ['checker', 'Checkers'], ['cross', 'Crosses'], ['waves', 'Waves'], ['noise', 'Noise'])" /></UFormField>
        <PanelColor v-model="theme.background.color" label="Behind it" />
        <PanelColor v-model="theme.background.pattern.color" label="Pattern color" />
        <UFormField label="Size" :hint="`${theme.background.pattern.size}px`"><USlider v-model="theme.background.pattern.size" :min="4" :max="100" size="sm" /></UFormField>
        <UFormField label="Strength" :hint="`${Math.round(theme.background.pattern.opacity * 100)}%`"><USlider v-model="theme.background.pattern.opacity" :min="0" :max="1" :step="0.05" size="sm" /></UFormField>
      </template>
      <template v-if="theme.background.type === 'animated'">
        <UFormField label="Animation"><USelect v-model="theme.background.animated.kind" :items="pick(['gradient', 'Moving gradient'], ['aurora', 'Aurora'], ['blobs', 'Blobs'], ['stars', 'Stars'])" /></UFormField>
        <PanelColor v-for="(_, i) in theme.background.animated.colors" :key="i" v-model="theme.background.animated.colors[i]!" :label="`Color ${i + 1}`" />
        <UFormField label="Loop length" :hint="`${theme.background.animated.speed}s`"><USlider v-model="theme.background.animated.speed" :min="4" :max="60" size="sm" /></UFormField>
      </template>
      <template v-if="theme.background.type !== 'solid'">
        <PanelColor v-model="theme.background.overlay.color" label="Overlay" />
        <UFormField label="Overlay strength" :hint="`${Math.round(theme.background.overlay.opacity * 100)}%`"><USlider v-model="theme.background.overlay.opacity" :min="0" :max="1" :step="0.05" size="sm" /></UFormField>
      </template>
    </PanelSection>

    <PanelSection title="Text">
      <UFormField label="Headings"><USelectMenu v-model="theme.typography.headingFont" :items="fonts" create-item @create="theme.typography.headingFont = $event" /></UFormField>
      <UFormField label="Everything else" description="Any Google Fonts name works."><USelectMenu v-model="theme.typography.bodyFont" :items="fonts" create-item @create="theme.typography.bodyFont = $event" /></UFormField>
      <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-upload" label="Upload a font" class="justify-self-start" @click="fontPicker?.click()" />
      <input ref="fontPicker" type="file" accept=".woff2,.woff,.ttf,.otf" hidden @change="uploadFont(($event.target as HTMLInputElement).files?.[0])" />
      <UFormField label="Size" :hint="`${theme.typography.baseSize}px`"><USlider v-model="theme.typography.baseSize" :min="13" :max="22" size="sm" /></UFormField>
      <UFormField label="Heading size" :hint="`${theme.typography.headingScale.toFixed(2)}x`"><USlider v-model="theme.typography.headingScale" :min="1" :max="3.5" :step="0.05" size="sm" /></UFormField>
      <div class="grid grid-cols-2 gap-3">
        <UFormField label="Heading weight"><USelect v-model="theme.typography.headingWeight" :items="[300, 400, 500, 600, 700, 800, 900]" /></UFormField>
        <UFormField label="Heading case"><USelect v-model="theme.typography.headingTransform" :items="pick(['none', 'As typed'], ['uppercase', 'Uppercase'], ['lowercase', 'Lowercase'])" /></UFormField>
      </div>
    </PanelSection>

    <PanelSection v-if="theme.layout.mode !== 'focus' && theme.layout.mode !== 'chat'" title="Title" collapsed>
      <UFormField label="Style"><USelect :model-value="header.style" :items="BANDS" @update:model-value="setHeader({ style: $event })" /></UFormField>
      <template v-if="header.style === 'band'">
        <PanelColor label="Band" :model-value="header.color" @update:model-value="setHeader({ color: $event })" />
        <PanelColor label="Text" :model-value="header.text" @update:model-value="setHeader({ text: $event })" />
        <UFormField label="Texture"><USelect :model-value="header.texture" :items="TEXTURES" @update:model-value="setHeader({ texture: $event })" /></UFormField>
      </template>
    </PanelSection>

    <PanelSection title="Fields and buttons" collapsed>
      <div class="grid grid-cols-2 gap-3">
        <UFormField label="Field style"><USelect v-model="theme.inputs.style" :items="pick(['outlined', 'Outlined'], ['filled', 'Filled'], ['underlined', 'Underlined'], ['soft', 'Soft'])" /></UFormField>
        <UFormField label="Field size"><USelect v-model="theme.inputs.size" :items="pick(['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'])" /></UFormField>
        <UFormField label="Button style"><USelect v-model="theme.buttons.style" :items="pick(['filled', 'Filled'], ['outline', 'Outline'], ['soft', 'Soft'], ['ghost', 'Text'], ['gradient', 'Gradient'])" /></UFormField>
        <UFormField label="Button position"><USelect v-model="theme.buttons.align" :items="pick(['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['stretch', 'Full width'])" /></UFormField>
        <UFormField label="Button shadow"><USelect v-model="theme.buttons.shadow" :items="pick(['none', 'None'], ['soft', 'Soft'], ['hard', 'Hard'])" /></UFormField>
      </div>
      <UFormField label="Field corners" :hint="`${theme.shape.inputRadius}px`"><USlider v-model="theme.shape.inputRadius" :min="0" :max="32" size="sm" /></UFormField>
      <UFormField label="Button corners" :hint="`${Math.min(theme.shape.buttonRadius, 32)}px`"><USlider :model-value="Math.min(theme.shape.buttonRadius, 32)" :min="0" :max="32" size="sm" @update:model-value="theme.shape.buttonRadius = $event ?? 0" /></UFormField>
      <UFormField label="Border width" :hint="`${theme.shape.borderWidth}px`"><USlider v-model="theme.shape.borderWidth" :min="0" :max="4" size="sm" /></UFormField>
      <PanelToggle v-model="theme.buttons.uppercase" label="Uppercase buttons" />
    </PanelSection>

    <PanelSection v-if="theme.layout.mode === 'classic'" title="Card" collapsed>
      <UFormField label="Corners" :hint="`${theme.shape.cardRadius}px`"><USlider v-model="theme.shape.cardRadius" :min="0" :max="48" size="sm" /></UFormField>
      <UFormField label="Padding" :hint="`${theme.shape.cardPadding}px`"><USlider v-model="theme.shape.cardPadding" :min="12" :max="96" size="sm" /></UFormField>
      <UFormField label="Opacity" :hint="`${Math.round(theme.shape.cardOpacity * 100)}%`"><USlider v-model="theme.shape.cardOpacity" :min="0" :max="1" :step="0.02" size="sm" /></UFormField>
      <UFormField v-if="theme.shape.cardOpacity < 1" label="Blur behind" :hint="`${theme.shape.cardBlur}px`"><USlider v-model="theme.shape.cardBlur" :min="0" :max="40" size="sm" /></UFormField>
      <UFormField label="Inner shading" :hint="`${theme.shape.innerShade ?? 0}px`"><USlider :model-value="theme.shape.innerShade ?? 0" :min="0" :max="32" size="sm" @update:model-value="theme.shape.innerShade = $event ?? 0" /></UFormField>
      <div class="grid grid-cols-2 gap-3">
        <UFormField label="Shadow"><USelect v-model="theme.shape.cardShadow" :items="pick(['none', 'None'], ['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large'], ['xl', 'Extra large'], ['hard', 'Hard'], ['glow', 'Glow'])" /></UFormField>
        <UFormField label="Frame"><USelect v-model="theme.chrome.kind" :items="pick(['none', 'None'], ['window', 'Window'], ['window-retro', 'Retro window'], ['terminal', 'Terminal'], ['browser', 'Browser'], ['paper', 'Paper'], ['sticker', 'Sticker'])" /></UFormField>
      </div>
      <template v-if="['window', 'window-retro', 'terminal', 'browser'].includes(theme.chrome.kind)">
        <UFormField label="Title bar text"><UInput v-model="theme.chrome.title" :placeholder="formTitle" /></UFormField>
        <PanelColor v-model="theme.chrome.barColor" label="Title bar" />
        <PanelToggle label="Gradient" :model-value="!!theme.chrome.barColorEnd" @update:model-value="theme.chrome.barColorEnd = $event ? '#000000' : ''" />
        <PanelColor v-if="theme.chrome.barColorEnd" v-model="theme.chrome.barColorEnd" label="Fades to" />
        <PanelColor v-model="theme.chrome.barText" label="Title bar text" />
        <UFormField v-if="theme.chrome.kind === 'window'" label="Window buttons"><USelect :model-value="theme.chrome.controls ?? 'dots'" :items="CONTROLS" @update:model-value="theme.chrome.controls = $event" /></UFormField>
      </template>
    </PanelSection>

    <PanelSection title="Logo and cover" collapsed>
      <PanelMedia v-model="logo" label="Logo" />
      <div v-if="theme.branding.logo" class="grid grid-cols-2 gap-3">
        <UFormField label="Height"><PanelNum :model-value="theme.branding.logoHeight" :min="16" :max="160" suffix="px" @update:model-value="theme.branding.logoHeight = $event ?? 40" /></UFormField>
        <UFormField label="Position"><USelect v-model="theme.branding.logoPosition" :items="pick(['top-left', 'Top left'], ['top-center', 'Top center'], ['card', 'In the card'])" /></UFormField>
      </div>
      <PanelMedia v-model="cover" label="Cover image" />
      <UFormField v-if="theme.branding.cover" label="Cover height" :hint="`${theme.branding.coverHeight}px`"><USlider v-model="theme.branding.coverHeight" :min="60" :max="480" :step="10" size="sm" /></UFormField>
      <PanelToggle label="Show &quot;Made with&quot; link" :model-value="!theme.branding.hideBadge" @update:model-value="theme.branding.hideBadge = !$event" />
    </PanelSection>

    <PanelSection title="Progress and motion" collapsed>
      <div class="grid grid-cols-2 gap-3">
        <UFormField label="Progress"><USelect v-model="theme.progress.kind" :items="pick(['bar', 'Bar'], ['steps', 'Steps'], ['dots', 'Dots'], ['fraction', 'Numbers'], ['none', 'None'])" /></UFormField>
        <UFormField label="Position"><USelect v-model="theme.progress.position" :items="pick(['top', 'Top of page'], ['card', 'Above questions'], ['bottom', 'Below buttons'])" /></UFormField>
      </div>
      <UFormField label="Page transition"><USelect v-model="theme.layout.transition" :items="pick(['none', 'None'], ['fade', 'Fade'], ['slide', 'Slide'], ['rise', 'Rise'], ['scale', 'Zoom'])" /></UFormField>
    </PanelSection>

    <PanelSection title="Custom CSS" collapsed>
      <UTextarea v-model="theme.customCss" :rows="10" class="font-mono" :ui="{ base: 'text-xs' }" placeholder=".fw-title { text-align: center; }" aria-label="Custom CSS" />
      <p class="text-xs text-muted">Applies to the form only. Common classes: .fw-card, .fw-title, .fw-field, .fw-label, .fw-input, .fw-choice, .fw-btn-primary.</p>
    </PanelSection>

    <ThemeAiDesigner v-model:open="aiOpen" :base="theme" :form-title="formTitle" @apply="apply" />
    <USlideover v-model:open="libraryOpen" title="Themes" side="left">
      <template #body>
        <template v-if="saved.length">
          <h3 class="mb-2 text-xs text-muted">Your themes</h3>
          <div class="mb-6 grid grid-cols-2 gap-3">
            <div v-for="s in saved" :key="s.id" class="group relative">
              <ThemeCard :theme="s.theme" :name="s.name" @click="apply(s.theme)" />
              <UButton size="xs" color="neutral" variant="solid" icon="i-lucide-trash-2" :aria-label="`Delete ${s.name}`" class="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" @click="removeSaved(s.id)" />
            </div>
          </div>
        </template>
        <h3 class="mb-2 text-xs text-muted">Presets</h3>
        <div class="grid grid-cols-2 gap-3"><ThemeCard v-for="p in PRESETS" :key="p.key" :theme="p.theme" :name="p.theme.name" @click="apply(p.theme)" /></div>
      </template>
    </USlideover>
  </div>
</template>

<style>
.layout-icon {
  position: relative;
  display: grid;
  place-items: center;
  height: 44px;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  background: var(--ui-bg);
  overflow: hidden;
}
.layout-icon.on {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 1px var(--ui-primary);
}
.layout-icon i:first-child {
  position: absolute;
}
.layout-icon i:last-child {
  width: 22px;
  height: 14px;
  background: linear-gradient(var(--ui-border-accented) 0 3px, transparent 3px 5px, var(--ui-border-accented) 5px 8px, transparent 8px 10px, var(--ui-border-accented) 10px 13px, transparent 13px);
}
.layout-icon:is(.left, .right) i:first-child {
  inset: 0 58% 0 0;
  background: var(--ui-bg-accented);
}
.layout-icon.left i:last-child {
  margin-left: 42%;
}
.layout-icon.right i:first-child {
  inset: 0 0 0 58%;
}
.layout-icon.right i:last-child {
  margin-right: 42%;
}
.layout-icon.behind i:first-child {
  inset: 0;
  background: var(--ui-bg-accented);
}
.layout-icon:is(.card, .behind) i:last-child {
  padding: 5px 6px;
  width: 34px;
  height: 24px;
  border: 1px solid var(--ui-border-accented);
  border-radius: 3px;
  background-color: var(--ui-bg);
  background-clip: content-box, border-box;
}
.layout-icon.focus i:last-child {
  height: 5px;
  background: var(--ui-border-accented);
}
.layout-icon.chat i:first-child {
  width: 18px;
  height: 7px;
  left: 12px;
  top: 11px;
  border-radius: 4px;
  background: var(--ui-border-accented);
}
.layout-icon.chat i:last-child {
  width: 18px;
  height: 7px;
  margin: 12px 0 0 18px;
  border-radius: 4px;
  background: var(--ui-text-dimmed);
}
</style>
