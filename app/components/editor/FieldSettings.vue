<script setup lang="ts">
import { HCA_KEYS, type FieldWidth, type FormField, type Prefill } from "#shared/forms/types";
import { WEIGHTS } from "#shared/forms/scoring";
import { SOCIALS } from "#shared/forms/social";
import { FIELDS, hasOptions, isInput, isQuizzable, isUpload, takesOptions } from "#shared/forms/fields";

const props = defineProps<{ field: FormField }>();
const editor = useEditor();
const f = computed(() => props.field);
const input = computed(() => isInput(f.value.type));
const visible = computed(() => input.value && f.value.type !== "hidden");
const set = (patch: Partial<FormField>) => editor.patchField(f.value.id, patch);
/** v-model for one setting of the field. */
const bind = <K extends keyof FormField>(key: K) => computed({ get: () => f.value[key], set: (v) => set({ [key]: v } as Partial<FormField>) });

const required = bind("required");
const help = bind("help");
const placeholder = bind("placeholder");
const min = bind("min");
const max = bind("max");
const step = bind("step");
const minLabel = bind("minLabel");
const maxLabel = bind("maxLabel");
const prefix = bind("prefix");
const suffix = bind("suffix");
const src = bind("src");
const height = bind("height");
const showIf = bind("showIf");
const { scoring, rate } = useScoring();

const typeItems = computed(() => [
  PALETTE_ITEMS.filter((i, n, all) => i.type !== f.value.type && isInput(i.type) === input.value && all.findIndex((x) => x.key === i.key) === n).map((i) => ({ label: i.label, icon: i.icon, onSelect: () => editor.changeType(f.value.id, i) })),
]);

const WIDTHS: { label: string; value: FieldWidth }[] = [
  { label: "Full", value: "full" },
  { label: "3/4", value: "three_quarters" },
  { label: "2/3", value: "two_thirds" },
  { label: "1/2", value: "half" },
  { label: "1/3", value: "third" },
  { label: "1/4", value: "quarter" },
];
const LAYOUTS = [
  { label: "List", value: "list" },
  { label: "Buttons", value: "buttons" },
  { label: "Cards", value: "cards" },
  { label: "Pills", value: "pills" },
] as const;
const SIZES = [
  { label: "Small", value: "sm" },
  { label: "Medium", value: "md" },
  { label: "Large", value: "lg" },
  { label: "Extra large", value: "xl" },
] as const;
const ALIGN = [
  { icon: "i-lucide-align-left", value: "left" },
  { icon: "i-lucide-align-center", value: "center" },
  { icon: "i-lucide-align-right", value: "right" },
] as const;
const TONES = [
  { label: "Info", value: "info" },
  { label: "Success", value: "success" },
  { label: "Warning", value: "warning" },
  { label: "Error", value: "error" },
] as const;
const ICONS = [
  { label: "Stars", value: "star" },
  { label: "Hearts", value: "heart" },
  { label: "Thumbs", value: "thumb" },
  { label: "Numbers", value: "number" },
] as const;
const ACCEPT = [
  { label: "Any file", value: "any" },
  { label: "Images", value: "image/*" },
  { label: "PDF", value: ".pdf" },
  { label: "Documents", value: ".pdf,.doc,.docx,.txt,.md" },
  { label: "Audio and video", value: "audio/*,video/*" },
  { label: "Custom", value: "custom" },
];
const acceptChoice = computed(() => (!f.value.accept ? "any" : (ACCEPT.find((a) => a.value === f.value.accept)?.value ?? "custom")));
const ADDRESS_PARTS = [
  { key: "line2", label: "Apartment, suite" },
  { key: "state", label: "State or region" },
  { key: "postal", label: "Postal code" },
  { key: "country", label: "Country" },
] as const;

// ---------- the name other things use for this answer ----------
const ref_ = computed(() => f.value.ref ?? "");
function setRef(raw: string) {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  if (clean && refsIn(editor.def.value, f.value.id).has(clean)) return notifyError(`Another field is already called ${clean}`);
  set({ ref: clean });
}

// ---------- starting value ----------
const SOURCES = [
  { label: "None", value: "none" },
  { label: "Fixed value", value: "default" },
  { label: "URL parameter", value: "url" },
  { label: "Hack Club account", value: "hca" },
];
const canPrefill = computed(() => input.value && !isUpload(f.value.type) && !["table", "social", "password", "submission_picker", "record_picker", "schedule", "payment", "matrix", "ranking", "availability", "location", "date_range"].includes(f.value.type));
function setSource(source: string) {
  if (source === "none") return set({ prefill: undefined });
  const start: Record<string, string> = { default: "", url: f.value.ref ?? "ref", hca: f.value.type === "email" ? "email" : f.value.type === "address" ? "address" : f.value.type === "phone" ? "phone" : "name" };
  set({ prefill: { source, value: start[source]! } as Prefill });
}
const setPrefill = (patch: Partial<Prefill>) => set({ prefill: { ...f.value.prefill!, ...patch } });

const sources = computed(() => ruleSources(editor.def.value, { fieldId: f.value.id }));
const reviewable = computed(() => editor.form.value.settings.reviewable);
const quiz = computed(() => isQuizzable(f.value.type));
const correctOptions = computed(() => (f.value.type === "yes_no" ? [{ id: "yes", label: "Yes" }, { id: "no", label: "No" }] : (f.value.options ?? [])));
const correct = computed<string | string[] | undefined>({
  get: () => (["multi_choice", "multi_select"].includes(f.value.type) ? (f.value.correct ?? []) : f.value.correct?.[0]),
  set: (v) => {
    const list = [v ?? []].flat().filter(Boolean) as string[];
    set({ correct: list.length ? list : undefined });
  },
});
</script>

<template>
  <div>
    <header class="flex items-center gap-2 border-b border-default px-4 py-3">
      <UIcon :name="FIELDS[f.type].icon" class="size-4 text-muted" />
      <h2 class="flex-1 truncate text-sm font-medium text-highlighted">{{ FIELDS[f.type].label }}</h2>
      <UDropdownMenu :items="typeItems" :content="{ align: 'end' }" :ui="{ content: 'max-h-96 w-56' }"><UButton size="xs" color="neutral" variant="outline" label="Change type" /></UDropdownMenu>
    </header>

    <PanelSection title="General">
      <EditorRichInput v-if="!['divider', 'image_block', 'video', 'pdf', 'html'].includes(f.type)" :label="input ? 'Label' : 'Text'" :rows="input ? 1 : 3" :model-value="f.label" @update:model-value="set({ label: $event ?? '' })" />
      <EditorRichInput v-if="visible" v-model="help" label="Caption" placeholder="Extra detail under the label" :rows="1" />
      <UFormField v-if="['short_text', 'long_text', 'email', 'phone', 'url', 'github', 'number', 'dropdown', 'multi_select', 'password', 'submission_picker', 'record_picker'].includes(f.type)" label="Placeholder"><UInput v-model="placeholder" /></UFormField>
      <PanelToggle v-if="visible" v-model="required" label="Required" />
      <PanelToggle v-if="f.type === 'url'" label="Allow several links" :model-value="f.multiple" @update:model-value="set({ multiple: $event || undefined })" />
      <PanelToggle v-if="visible" label="Show label" :model-value="!f.hideLabel" @update:model-value="set({ hideLabel: !$event })" />

      <div v-if="f.type === 'heading' || f.type === 'statement'" class="grid grid-cols-2 gap-3">
        <UFormField label="Size"><USelect :model-value="f.size ?? 'md'" :items="[...SIZES]" @update:model-value="set({ size: $event })" /></UFormField>
        <UFormField label="Align"><UTabs :model-value="f.align ?? 'left'" :items="[...ALIGN]" :content="false" size="xs" color="neutral" @update:model-value="set({ align: $event as 'left' })" /></UFormField>
      </div>
      <template v-if="f.type === 'section'">
        <EditorRichInput v-model="help" label="Caption" :rows="1" />
        <PanelToggle label="Start closed" :model-value="f.collapsed" @update:model-value="set({ collapsed: $event })" />
        <p class="text-xs text-muted">Holds every field after it, until the next section or a divider.</p>
      </template>
      <UFormField v-if="f.type === 'banner'" label="Style"><USelect :model-value="f.tone ?? 'info'" :items="[...TONES]" @update:model-value="set({ tone: $event })" /></UFormField>
      <template v-if="f.type === 'image_block'">
        <PanelMedia v-model="src" label="Image" />
        <UFormField label="Alt text" description="Describes the image to people who can't see it."><UInput :model-value="f.alt ?? ''" @update:model-value="set({ alt: String($event) })" /></UFormField>
        <UFormField label="Align"><UTabs :model-value="f.align ?? 'left'" :items="[...ALIGN]" :content="false" size="xs" color="neutral" @update:model-value="set({ align: $event as 'left' })" /></UFormField>
      </template>
      <PanelMedia v-if="f.type === 'video'" v-model="src" kind="video" label="YouTube, Vimeo, Loom or video file link" />
      <template v-if="f.type === 'pdf'">
        <PanelMedia v-model="src" kind="pdf" accept="application/pdf" label="PDF" />
        <UFormField label="Height"><PanelNum v-model="height" :min="40" :max="2000" suffix="px" /></UFormField>
      </template>
      <template v-if="f.type === 'html'">
        <UFormField label="HTML" description="Runs in its own frame, separate from the form."><UTextarea :model-value="f.html ?? ''" :rows="8" class="font-mono" :ui="{ base: 'text-xs' }" @update:model-value="set({ html: String($event) })" /></UFormField>
        <UFormField label="Height"><PanelNum v-model="height" :min="40" :max="2000" suffix="px" /></UFormField>
      </template>
      <template v-if="['image_block', 'video', 'pdf', 'html'].includes(f.type)">
        <PanelToggle label="Show caption" :model-value="!f.hideLabel" @update:model-value="set({ hideLabel: !$event })" />
        <UFormField v-if="!f.hideLabel" label="Caption"><UInput :model-value="f.label" @update:model-value="set({ label: String($event) })" /></UFormField>
      </template>
    </PanelSection>

    <PanelSection v-if="f.type === 'submission_picker' || f.type === 'record_picker'" title="Choices"><EditorPickerSettings :field="f" /></PanelSection>
    <PanelSection v-if="f.type === 'schedule'" title="Times"><EditorScheduleSettings :field="f" /></PanelSection>
    <PanelSection v-if="f.type === 'payment'" title="Payment"><EditorPaymentSettings :field="f" /></PanelSection>
    <PanelSection v-if="f.type === 'social'" title="Sites">
      <UCheckboxGroup :model-value="f.platforms ?? []" :items="SOCIALS.map((x) => ({ label: x.label, value: x.key as string }))" size="sm" @update:model-value="set({ platforms: $event as string[] })" />
    </PanelSection>
    <PanelSection v-if="takesOptions(f.type) && f.options" :title="f.type === 'matrix' ? 'Rows' : f.type === 'consent' ? 'Statements' : 'Options'">
      <EditorOptionsEditor :field="f" list="options" :images="f.type === 'single_choice' || f.type === 'multi_choice'" :points="hasOptions(f.type) && !!f.options.some((o) => o.points !== undefined)" />
      <PanelToggle v-if="f.type === 'single_choice' || f.type === 'multi_choice'" label="Allow other" description="Adds an option people fill in themselves." :model-value="f.allowOther" @update:model-value="set({ allowOther: $event })" />
      <PanelToggle v-if="hasOptions(f.type)" label="Shuffle options" :model-value="f.randomize" @update:model-value="set({ randomize: $event })" />
      <div v-if="f.type === 'single_choice' || f.type === 'multi_choice'" class="grid grid-cols-2 gap-3">
        <UFormField label="Layout"><USelect :model-value="f.choiceStyle ?? 'list'" :items="[...LAYOUTS]" @update:model-value="set({ choiceStyle: $event })" /></UFormField>
        <UFormField v-if="f.choiceStyle !== 'pills'" label="Columns"><USelect :model-value="f.choiceColumns ?? 1" :items="[1, 2, 3, 4]" @update:model-value="set({ choiceColumns: $event })" /></UFormField>
      </div>
    </PanelSection>
    <PanelSection v-if="f.type === 'matrix' || f.type === 'table'" title="Columns">
      <EditorOptionsEditor :field="f" list="columns" />
      <PanelToggle v-if="f.type === 'matrix'" label="Several answers per row" :model-value="f.multiPerRow" @update:model-value="set({ multiPerRow: $event })" />
      <div v-else class="grid grid-cols-2 gap-3">
        <UFormField label="Fewest rows"><PanelNum v-model="min" :min="0" :max="50" placeholder="1" /></UFormField>
        <UFormField label="Most rows"><PanelNum v-model="max" :min="1" :max="50" placeholder="50" /></UFormField>
      </div>
    </PanelSection>

    <PanelSection v-if="['short_text', 'long_text', 'rich_text', 'password', 'number', 'slider', 'scale', 'rating', 'multi_choice', 'multi_select', 'file', 'date', 'datetime', 'date_range', 'address', 'consent', 'availability'].includes(f.type)" title="Validation and format">
      <div v-if="['short_text', 'long_text', 'rich_text', 'number', 'slider', 'multi_choice', 'multi_select'].includes(f.type)" class="grid grid-cols-2 gap-3">
        <UFormField :label="f.type.endsWith('text') ? 'Min length' : f.type.startsWith('multi') ? 'Pick at least' : 'Minimum'"><PanelNum v-model="min" /></UFormField>
        <UFormField :label="f.type.endsWith('text') ? 'Max length' : f.type.startsWith('multi') ? 'Pick at most' : 'Maximum'"><PanelNum v-model="max" /></UFormField>
        <template v-if="f.type === 'number' || f.type === 'slider'">
          <UFormField label="Step"><PanelNum v-model="step" :min="0" placeholder="Any" /></UFormField>
          <span />
          <UFormField label="Prefix"><UInput v-model="prefix" placeholder="$" /></UFormField>
          <UFormField label="Suffix"><UInput v-model="suffix" placeholder="kg" /></UFormField>
        </template>
      </div>
      <UFormField v-if="f.type === 'password'" label="Has to match" description="Leave empty to accept anything. Checked when the form is submitted, and what people type is never saved."><UInput :model-value="f.secret ?? ''" @update:model-value="set({ secret: String($event) })" /></UFormField>
      <template v-if="f.type === 'short_text'">
        <UFormField label="Pattern" description="A regular expression the whole answer has to match."><UInput :model-value="f.pattern ?? ''" class="font-mono" placeholder="[A-Z]{3}-\d+" @update:model-value="set({ pattern: String($event) })" /></UFormField>
        <UFormField v-if="f.pattern" label="Message when it doesn't match"><UInput :model-value="f.patternMessage ?? ''" @update:model-value="set({ patternMessage: String($event) })" /></UFormField>
      </template>
      <div v-if="f.type === 'scale'" class="grid grid-cols-2 gap-3">
        <UFormField label="From"><USelect :model-value="f.min ?? 1" :items="[0, 1]" @update:model-value="set({ min: $event })" /></UFormField>
        <UFormField label="To"><USelect :model-value="f.max ?? 5" :items="[3, 4, 5, 6, 7, 8, 9, 10]" @update:model-value="set({ max: $event })" /></UFormField>
      </div>
      <div v-if="f.type === 'scale' || f.type === 'slider'" class="grid grid-cols-2 gap-3">
        <UFormField label="Low label"><UInput v-model="minLabel" /></UFormField>
        <UFormField label="High label"><UInput v-model="maxLabel" /></UFormField>
      </div>
      <div v-if="f.type === 'rating'" class="grid grid-cols-2 gap-3">
        <UFormField label="Icon"><USelect :model-value="f.icon ?? 'star'" :items="[...ICONS]" @update:model-value="set({ icon: $event })" /></UFormField>
        <UFormField label="Out of"><USelect :model-value="f.max ?? 5" :items="[3, 4, 5, 6, 7, 8, 9, 10]" @update:model-value="set({ max: $event })" /></UFormField>
      </div>
      <template v-if="f.type === 'file'">
        <UFormField label="Accept"><USelect :model-value="acceptChoice" :items="ACCEPT" @update:model-value="set({ accept: $event === 'any' ? '' : $event === 'custom' ? '.zip' : $event })" /></UFormField>
        <UFormField v-if="acceptChoice === 'custom'" label="File types" description="Extensions or MIME types, separated by commas."><UInput :model-value="f.accept" @update:model-value="set({ accept: String($event) })" /></UFormField>
        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Most files"><PanelNum v-model="max" :min="1" :max="20" /></UFormField>
          <UFormField label="Size limit"><PanelNum :model-value="f.maxSizeMb ?? 10" :min="1" :max="100" suffix="MB" @update:model-value="set({ maxSizeMb: $event ?? 10 })" /></UFormField>
        </div>
      </template>
      <div v-if="['date', 'datetime', 'date_range'].includes(f.type)" class="grid grid-cols-2 gap-3">
        <UFormField label="Earliest"><UInput type="date" :model-value="f.minDate ?? ''" @update:model-value="set({ minDate: String($event) })" /></UFormField>
        <UFormField label="Latest"><UInput type="date" :model-value="f.maxDate ?? ''" @update:model-value="set({ maxDate: String($event) })" /></UFormField>
      </div>
      <template v-if="f.type === 'address'">
        <PanelToggle v-for="p in ADDRESS_PARTS" :key="p.key" :label="p.label" :model-value="f.addressParts?.[p.key]" @update:model-value="set({ addressParts: { ...f.addressParts, [p.key]: $event } })" />
      </template>
      <PanelToggle v-if="f.type === 'consent' && !f.options?.length" label="Show as a switch" :model-value="f.toggle" @update:model-value="set({ toggle: $event })" />
      <UFormField v-if="f.type === 'availability'" label="Pick at least"><PanelNum v-model="min" :min="0" :max="28" suffix="slots" /></UFormField>
    </PanelSection>

    <PanelSection v-if="canPrefill" title="Default value" :collapsed="f.type !== 'hidden' && !f.prefill">
      <UFormField label="Fill in from"><USelect :model-value="f.prefill?.source ?? 'none'" :items="f.type === 'hidden' ? SOURCES.slice(1) : SOURCES" @update:model-value="setSource" /></UFormField>
      <UFormField v-if="f.prefill?.source === 'default'" label="Value" :description="takesOptions(f.type) ? 'The label of the option to pick.' : undefined"><UInput :model-value="f.prefill.value" @update:model-value="setPrefill({ value: String($event) })" /></UFormField>
      <UFormField v-if="f.prefill?.source === 'url'" label="Parameter" :description="`Filled in from ?${f.prefill.value || 'name'}= on the link.`"><UInput :model-value="f.prefill.value" class="font-mono" @update:model-value="setPrefill({ value: String($event) })" /></UFormField>
      <template v-if="f.prefill?.source === 'hca'">
        <UFormField label="From the account"><USelect :model-value="f.prefill.value" :items="HCA_KEYS.map((k) => ({ label: k.label, value: k.key as string }))" @update:model-value="setPrefill({ value: $event })" /></UFormField>
        <PanelToggle v-if="f.type !== 'hidden'" label="Lock the answer" description="People see it but can't change it." :model-value="f.prefill.locked" @update:model-value="setPrefill({ locked: $event || undefined })" />
      </template>
    </PanelSection>

    <PanelSection v-if="f.type !== 'hidden'" title="Conditional logic" :collapsed="!f.showIf">
      <p class="text-xs text-muted">{{ f.showIf ? "Shown only when this is true." : "Always shown. Add a condition to show it only for some answers." }}</p>
      <EditorRuleEditor v-model="showIf" :sources="sources" />
    </PanelSection>

    <PanelSection v-if="quiz" title="Quiz" :collapsed="!f.correct && !f.options?.some((o) => o.points !== undefined)">
      <UFormField label="Correct answer" description="Worth one point.">
        <USelectMenu v-if="correctOptions.length" v-model="correct" value-key="id" label-key="label" :items="correctOptions" :multiple="['multi_choice', 'multi_select'].includes(f.type)" placeholder="None" clear />
        <UInputTags v-else :model-value="f.correct ?? []" placeholder="Accepted answers" @update:model-value="set({ correct: ($event as string[]).length ? ($event as string[]) : undefined })" />
      </UFormField>
      <PanelToggle v-if="hasOptions(f.type)" label="Points for each option" :model-value="f.options!.some((o) => o.points !== undefined)" @update:model-value="set({ options: f.options!.map(({ points, ...o }) => ($event ? { ...o, points: points ?? 0 } : o)) })" />
    </PanelSection>

    <PanelSection v-if="visible && reviewable" title="Reviewing" collapsed>
      <PanelToggle label="Reviewers rate this answer" :model-value="!!scoring[f.id]" @update:model-value="rate(f.id, $event ? {} : null)" />
      <template v-if="scoring[f.id]">
        <UFormField label="What to look for"><UTextarea :model-value="scoring[f.id]!.rubric ?? ''" autoresize :rows="2" @update:model-value="rate(f.id, { rubric: String($event) || undefined })" /></UFormField>
        <UFormField label="Weight"><USelect :model-value="scoring[f.id]!.weight" :items="WEIGHTS" @update:model-value="rate(f.id, { weight: $event })" /></UFormField>
      </template>
      <PanelToggle label="Hide in blind review" description="For answers that say who someone is." :model-value="f.identifying" @update:model-value="set({ identifying: $event })" />
    </PanelSection>

    <PanelSection title="Advanced" collapsed>
      <UFormField v-if="f.type !== 'hidden'" label="Width"><USelect :model-value="f.width ?? 'full'" :items="WIDTHS" @update:model-value="set({ width: $event === 'full' ? undefined : $event })" /></UFormField>
      <UFormField v-if="input" label="Name" description="Used in links, webhooks, exports and references.">
        <UInput :model-value="ref_" class="font-mono" @change="setRef(($event.target as HTMLInputElement).value)" />
      </UFormField>
      <UFormField v-if="f.type === 'hidden'" label="Label"><UInput :model-value="f.label" @update:model-value="set({ label: String($event) })" /></UFormField>
    </PanelSection>
  </div>
</template>
