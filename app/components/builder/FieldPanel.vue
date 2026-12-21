<script setup lang="ts">
// Properties of one question or layout block.
import type { FieldType, FieldWidth, FormDefinition, FormField } from "#shared/forms/types";
import { HCA_KEYS } from "#shared/forms/types";
import { FIELDS, hasOptions, isInput, isQuizzable, isUpload, opt, refFromLabel, safeRegex } from "#shared/forms/fields";
const pipeRef = (s: string) => `{{${s}}}`;

const props = defineProps<{ field: FormField; def: FormDefinition; reviewable: boolean }>();
const emit = defineEmits<{ replace: [FormField]; duplicate: []; remove: [] }>();
const f = computed(() => props.field);
const spec = computed(() => FIELDS[f.value.type]);
const input = computed(() => isInput(f.value.type));
const groups = computed(() => paletteGroups());

/** Sets a property, deleting it when empty so the definition stays clean. */
function set<K extends keyof FormField>(key: K, value: FormField[K] | undefined | null | "") {
  const target = props.field as Record<string, unknown>;
  if (value === undefined || value === null || value === "" || value === false || (Array.isArray(value) && !value.length)) delete target[key];
  else target[key] = value;
}
function changeType(type: FieldType) {
  if (type !== f.value.type) emit("replace", switchType(f.value, type));
}

const refPlaceholder = computed(() => refFromLabel(f.value.label));
const refTaken = computed(() => !!f.value.ref && refsIn(props.def, f.value.id).has(f.value.ref));
function setRef(v: string) {
  const clean = v.trim() ? refFromLabel(v) : "";
  set("ref", clean);
}
const textual = computed(() => ["short_text", "long_text", "email", "phone", "url", "number", "github", "dropdown", "address"].includes(f.value.type));
const WIDTHS: { value: FieldWidth; label: string }[] = [
  { value: "full", label: "Full" },
  { value: "two_thirds", label: "⅔" },
  { value: "half", label: "½" },
  { value: "third", label: "⅓" },
];

// ---------- prefill ----------
const prefillSource = computed({
  get: () => f.value.prefill?.source ?? "none",
  set: (s: string) => {
    if (s === "none") return set("prefill", undefined);
    const value = s === "hca" ? (f.value.type === "email" ? "email" : f.value.type === "address" ? "address" : f.value.type === "phone" ? "phone" : "name") : s === "url" ? (f.value.ref || refPlaceholder.value) : "";
    set("prefill", { source: s as "url" | "hca" | "default", value, ...(s === "hca" ? { locked: f.value.prefill?.locked ?? false } : {}) });
  },
});
const canPrefill = computed(() => input.value && !isUpload(f.value.type) && !["matrix", "ranking", "availability", "consent"].includes(f.value.type));

// ---------- file accept ----------
const ACCEPTS = [
  { value: "", label: "Anything" },
  { value: "image/*", label: "Images" },
  { value: ".pdf", label: "PDF" },
  { value: ".pdf,.doc,.docx,.txt,.md,.rtf,.odt", label: "Documents" },
  { value: "video/*", label: "Video" },
  { value: ".zip", label: "ZIP" },
];
const acceptPreset = computed(() => (ACCEPTS.some((a) => a.value === (f.value.accept ?? "")) ? (f.value.accept ?? "") : "custom"));

// ---------- quiz ----------
const correctText = computed({
  get: () => (f.value.correct ?? []).join(", "),
  set: (v: string) => set("correct", v.split(",").map((s) => s.trim()).filter(Boolean)),
});
function toggleCorrect(id: string) {
  const cur = f.value.correct ?? [];
  if (f.value.type === "multi_choice") set("correct", cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id]);
  else set("correct", cur[0] === id ? [] : [id]);
}
const showPoints = computed(() => hasOptions(f.value.type) && (f.value.options ?? []).some((o) => o.points));
const pointsOn = ref(showPoints.value);
const sources = computed(() => ruleSources(props.def, { fieldId: f.value.id }));
const patternBad = computed(() => !!f.value.pattern && !safeRegex(f.value.pattern));
</script>

<template>
  <div class="fp">
    <div class="fp-head">
      <span class="fp-icon" aria-hidden="true">{{ spec.icon }}</span>
      <select class="select select-sm grow" :value="f.type" aria-label="Question type" @change="changeType(($event.target as HTMLSelectElement).value as FieldType)">
        <optgroup v-for="g in groups" :key="g.group" :label="g.group">
          <option v-for="t in g.items" :key="t.type" :value="t.type">{{ t.label }}</option>
        </optgroup>
      </select>
      <button type="button" class="btn btn-ghost btn-sm btn-icon" title="Duplicate (Ctrl/⌘ D)" aria-label="Duplicate" @click="emit('duplicate')">⧉</button>
      <button type="button" class="btn btn-ghost btn-sm btn-icon btn-danger" title="Delete" aria-label="Delete" @click="emit('remove')">🗑</button>
    </div>

    <BuilderSection title="Content">
      <template v-if="f.type === 'divider'"><p class="muted small">A horizontal line between blocks.</p></template>
      <template v-else-if="f.type === 'image_block'">
        <BuilderImageInput :model-value="f.src" label="Image" @update:model-value="set('src', $event)" />
        <div class="field"><label>Alt text</label><input class="input input-sm" :value="f.alt ?? ''" placeholder="Describe the image" @input="set('alt', ($event.target as HTMLInputElement).value)" /></div>
        <div class="field"><label>Caption</label><input class="input input-sm" :value="f.hideLabel ? '' : f.label" placeholder="Optional" @input="set('label', ($event.target as HTMLInputElement).value); set('hideLabel', !($event.target as HTMLInputElement).value)" /></div>
      </template>
      <template v-else-if="f.type === 'video'">
        <div class="field">
          <label>Video link</label>
          <input class="input input-sm" :value="f.src ?? ''" placeholder="YouTube, Vimeo, Loom or an .mp4 link" @change="set('src', ($event.target as HTMLInputElement).value.trim())" />
        </div>
        <div class="field"><label>Title above it</label><input class="input input-sm" :value="f.hideLabel ? '' : f.label" placeholder="Optional" @input="set('label', ($event.target as HTMLInputElement).value); set('hideLabel', !($event.target as HTMLInputElement).value)" /></div>
      </template>
      <template v-else>
        <BuilderTextArea :model-value="f.label" :def="def" :label="f.type === 'statement' ? 'Text' : 'Question'" :rows="f.type === 'statement' ? 4 : 2" hint="**bold**, *italic*, [links](https://…). {{ref}} inserts an answer." @update:model-value="set('label', $event ?? '')" />
        <BuilderTextArea v-if="f.type !== 'statement'" :model-value="f.help" :def="def" label="Help text" placeholder="Optional details under the question" @update:model-value="set('help', $event)" />
        <div v-if="f.type === 'statement'" class="field">
          <label>Size</label>
          <UiSeg :model-value="f.size ?? 'md'" :options="[{ value: 'sm', label: 'Small' }, { value: 'md', label: 'Normal' }, { value: 'lg', label: 'Large' }, { value: 'xl', label: 'Heading' }]" @update:model-value="set('size', $event)" />
        </div>
      </template>
      <div class="field">
        <label>Width</label>
        <UiSeg :model-value="f.width ?? 'full'" :options="WIDTHS" @update:model-value="set('width', $event === 'full' ? undefined : $event)" />
        <span class="field-hint">Put short fields side by side. Phones always stack them.</span>
      </div>
    </BuilderSection>

    <BuilderSection v-if="input && f.type !== 'hidden'" title="Answer">
      <UiSwitch :model-value="!!f.required" label="Required" @update:model-value="set('required', $event)" />
      <UiSwitch :model-value="!!f.hideLabel" label="Hide the question text" hint="Still read out to screen readers via the input." @update:model-value="set('hideLabel', $event)" />
      <div v-if="textual" class="field">
        <label>Placeholder</label>
        <input class="input input-sm" :value="f.placeholder ?? ''" @input="set('placeholder', ($event.target as HTMLInputElement).value)" />
      </div>
    </BuilderSection>

    <BuilderSection v-if="input" title="Answer name" :open="f.type === 'hidden'" :hint="`{{${f.ref || refPlaceholder}}}`">
      <div class="field">
        <input class="input input-sm mono" :value="f.ref ?? ''" :placeholder="refPlaceholder" aria-label="Answer name" @change="setRef(($event.target as HTMLInputElement).value)" />
        <span v-if="refTaken" class="field-error">Another question uses this name; it'll get a number added.</span>
        <span class="field-hint">Used for {{ pipeRef("piping") }}, prefilling with <code>?{{ f.ref || refPlaceholder }}=…</code>, exports and webhooks.</span>
      </div>
    </BuilderSection>

    <!-- type-specific -->
    <BuilderSection v-if="f.options && ['single_choice', 'multi_choice', 'dropdown', 'ranking', 'consent', 'matrix'].includes(f.type)" :title="f.type === 'matrix' ? 'Rows and columns' : f.type === 'consent' ? 'Statements' : 'Options'">
      <BuilderOptionsEditor
        v-model="f.options"
        :label="f.type === 'matrix' ? 'Rows' : f.type === 'consent' ? 'Statements' : 'Options'"
        :images="f.type === 'single_choice' || f.type === 'multi_choice'"
        :points="pointsOn"
        :multiline="f.type === 'consent'"
        :add-label="f.type === 'matrix' ? 'Add row' : f.type === 'consent' ? 'Add statement' : 'Add option'"
      />
      <template v-if="f.type === 'matrix'">
        <BuilderOptionsEditor v-if="f.columns" v-model="f.columns" label="Columns" add-label="Add column" />
        <UiSwitch :model-value="!!f.multiPerRow" label="Several answers per row" @update:model-value="set('multiPerRow', $event)" />
      </template>
      <template v-if="f.type === 'single_choice' || f.type === 'multi_choice'">
        <UiSwitch :model-value="!!f.allowOther" label="“Other” with a text box" @update:model-value="set('allowOther', $event)" />
        <UiSwitch :model-value="!!f.randomize" label="Shuffle the order" @update:model-value="set('randomize', $event)" />
        <div class="bgrid">
          <div class="field">
            <label>Style</label>
            <select class="select select-sm" :value="f.choiceStyle ?? ''" @change="set('choiceStyle', (($event.target as HTMLSelectElement).value || undefined) as FormField['choiceStyle'])">
              <option value="">Theme default</option>
              <option value="list">List</option>
              <option value="buttons">Buttons</option>
              <option value="cards">Cards</option>
              <option value="pills">Pills</option>
            </select>
          </div>
          <div class="field">
            <label>Columns</label>
            <select class="select select-sm" :value="f.choiceColumns ?? ''" @change="set('choiceColumns', Number(($event.target as HTMLSelectElement).value) || undefined)">
              <option value="">Auto</option>
              <option v-for="n in 4" :key="n" :value="n">{{ n }}</option>
            </select>
          </div>
        </div>
      </template>
      <UiSwitch v-if="f.type === 'dropdown'" :model-value="!!f.searchable" label="Type to search" hint="For long lists like countries." @update:model-value="set('searchable', $event)" />
      <UiSwitch v-if="hasOptions(f.type)" v-model="pointsOn" label="Quiz points per option" hint="Adds to {{score}} when picked." />
      <div v-if="f.type === 'multi_choice'" class="bgrid">
        <BuilderNum :model-value="f.min" label="Pick at least" :min="0" @update:model-value="set('min', $event)" />
        <BuilderNum :model-value="f.max" label="Pick at most" :min="0" @update:model-value="set('max', $event)" />
      </div>
    </BuilderSection>
    <BuilderSection v-else-if="f.type === 'consent'" title="Statements">
      <p class="muted small">A single “I agree” box. Add statements to make one box per statement.</p>
      <button type="button" class="btn btn-sm" style="align-self: flex-start" @click="set('options', [opt('I agree to the terms')])">+ Add statements</button>
    </BuilderSection>

    <BuilderSection v-if="['short_text', 'long_text'].includes(f.type)" title="Length and format">
      <div class="bgrid">
        <BuilderNum :model-value="f.min" label="Min characters" :min="0" @update:model-value="set('min', $event)" />
        <BuilderNum :model-value="f.max" label="Max characters" :min="1" :placeholder="f.type === 'short_text' ? '300' : '5000'" @update:model-value="set('max', $event)" />
      </div>
      <template v-if="f.type === 'short_text'">
        <div class="field">
          <label>Must match (regular expression)</label>
          <input class="input input-sm mono" :value="f.pattern ?? ''" placeholder="e.g. [A-Z]{3}-\d{4}" @change="set('pattern', ($event.target as HTMLInputElement).value)" />
          <span v-if="patternBad" class="field-error">That pattern isn't valid, so it won't be checked.</span>
        </div>
        <div v-if="f.pattern" class="field">
          <label>Message when it doesn't match</label>
          <input class="input input-sm" :value="f.patternMessage ?? ''" placeholder="That doesn't look right" @input="set('patternMessage', ($event.target as HTMLInputElement).value)" />
        </div>
      </template>
    </BuilderSection>

    <BuilderSection v-if="['number', 'slider'].includes(f.type)" title="Range and units">
      <div class="bgrid3">
        <BuilderNum :model-value="f.min" label="Min" @update:model-value="set('min', $event)" />
        <BuilderNum :model-value="f.max" label="Max" @update:model-value="set('max', $event)" />
        <BuilderNum :model-value="f.step" label="Step" :min="0" :placeholder="f.type === 'slider' ? '1' : 'any'" @update:model-value="set('step', $event)" />
      </div>
      <div class="bgrid">
        <div class="field"><label>Before (e.g. $)</label><input class="input input-sm" :value="f.prefix ?? ''" @input="set('prefix', ($event.target as HTMLInputElement).value)" /></div>
        <div class="field"><label>After (e.g. kg)</label><input class="input input-sm" :value="f.suffix ?? ''" @input="set('suffix', ($event.target as HTMLInputElement).value)" /></div>
      </div>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'scale'" title="Scale">
      <div class="bgrid">
        <div class="field">
          <label>From</label>
          <select class="select select-sm" :value="f.min ?? 1" @change="set('min', Number(($event.target as HTMLSelectElement).value))">
            <option :value="0">0</option>
            <option :value="1">1</option>
          </select>
        </div>
        <div class="field">
          <label>To</label>
          <select class="select select-sm" :value="f.max ?? 5" @change="set('max', Number(($event.target as HTMLSelectElement).value))">
            <option v-for="n in 9" :key="n" :value="n + 1">{{ n + 1 }}</option>
          </select>
        </div>
      </div>
      <div class="bgrid">
        <div class="field"><label>Low label</label><input class="input input-sm" :value="f.minLabel ?? ''" @input="set('minLabel', ($event.target as HTMLInputElement).value)" /></div>
        <div class="field"><label>High label</label><input class="input input-sm" :value="f.maxLabel ?? ''" @input="set('maxLabel', ($event.target as HTMLInputElement).value)" /></div>
      </div>
      <span class="field-hint">0 to 10 makes it an NPS question; the summary shows the Net Promoter Score.</span>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'rating'" title="Rating">
      <div class="bgrid">
        <div class="field">
          <label>Icon</label>
          <select class="select select-sm" :value="f.icon ?? 'star'" @change="set('icon', ($event.target as HTMLSelectElement).value as FormField['icon'])">
            <option value="star">★ Stars</option>
            <option value="heart">♥ Hearts</option>
            <option value="thumb">👍 Thumbs</option>
            <option value="number">1 2 3 Numbers</option>
          </select>
        </div>
        <div class="field">
          <label>Out of</label>
          <select class="select select-sm" :value="f.max ?? 5" @change="set('max', Number(($event.target as HTMLSelectElement).value))">
            <option v-for="n in 8" :key="n" :value="n + 2">{{ n + 2 }}</option>
          </select>
        </div>
      </div>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'date'" title="Allowed dates">
      <div class="bgrid">
        <div class="field"><label>Earliest</label><input class="input input-sm" type="date" :value="f.minDate ?? ''" @change="set('minDate', ($event.target as HTMLInputElement).value)" /></div>
        <div class="field"><label>Latest</label><input class="input input-sm" type="date" :value="f.maxDate ?? ''" @change="set('maxDate', ($event.target as HTMLInputElement).value)" /></div>
      </div>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'file'" title="Files">
      <div class="field">
        <label>Accept</label>
        <select class="select select-sm" :value="acceptPreset" @change="set('accept', ($event.target as HTMLSelectElement).value === 'custom' ? '.pdf,.png' : ($event.target as HTMLSelectElement).value)">
          <option v-for="a in ACCEPTS" :key="a.value" :value="a.value">{{ a.label }}</option>
          <option value="custom">Custom…</option>
        </select>
        <input v-if="acceptPreset === 'custom'" class="input input-sm mono" :value="f.accept ?? ''" placeholder=".pdf,.png,image/*" @change="set('accept', ($event.target as HTMLInputElement).value)" />
      </div>
      <div class="bgrid">
        <BuilderNum :model-value="f.max ?? 1" label="Max files" :min="1" :max="20" @update:model-value="set('max', $event ?? 1)" />
        <BuilderNum :model-value="f.maxSizeMb ?? 10" label="Max MB each" :min="1" :max="100" @update:model-value="set('maxSizeMb', $event ?? 10)" />
      </div>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'address'" title="Address parts">
      <label class="check"><input type="checkbox" :checked="!!f.addressParts?.line2" @change="f.addressParts = { ...f.addressParts, line2: ($event.target as HTMLInputElement).checked }" /> Second address line</label>
      <label class="check"><input type="checkbox" :checked="!!f.addressParts?.state" @change="f.addressParts = { ...f.addressParts, state: ($event.target as HTMLInputElement).checked }" /> State / region</label>
      <label class="check"><input type="checkbox" :checked="!!f.addressParts?.postal" @change="f.addressParts = { ...f.addressParts, postal: ($event.target as HTMLInputElement).checked }" /> Postal code (required when shown)</label>
      <label class="check"><input type="checkbox" :checked="!!f.addressParts?.country" @change="f.addressParts = { ...f.addressParts, country: ($event.target as HTMLInputElement).checked }" /> Country (required when shown)</label>
    </BuilderSection>

    <BuilderSection v-if="f.type === 'availability'" title="Availability">
      <BuilderNum :model-value="f.min" label="Pick at least this many slots" :min="0" @update:model-value="set('min', $event)" />
    </BuilderSection>

    <BuilderSection v-if="canPrefill || f.type === 'hidden'" :title="f.type === 'hidden' ? 'Value' : 'Prefill'" :open="f.type === 'hidden' || !!f.prefill">
      <div class="field">
        <label>{{ f.type === "hidden" ? "Comes from" : "Start with" }}</label>
        <select v-model="prefillSource" class="select select-sm">
          <option v-if="f.type !== 'hidden'" value="none">Nothing</option>
          <option value="url">A link parameter (?name=…)</option>
          <option value="hca">Their Hack Club account</option>
          <option value="default">A fixed value</option>
        </select>
      </div>
      <template v-if="f.prefill">
        <div v-if="f.prefill.source === 'url'" class="field">
          <label>Parameter name</label>
          <input class="input input-sm mono" :value="f.prefill.value" @change="f.prefill!.value = ($event.target as HTMLInputElement).value.replace(/[^A-Za-z0-9_.-]/g, '') || 'ref'" />
          <span class="field-hint">e.g. <code>/f/your-form?{{ f.prefill.value }}=twitter</code></span>
        </div>
        <div v-else-if="f.prefill.source === 'hca'" class="field">
          <label>Which detail</label>
          <select class="select select-sm" :value="f.prefill.value" @change="f.prefill!.value = ($event.target as HTMLSelectElement).value">
            <option v-for="k in HCA_KEYS" :key="k.key" :value="k.key">{{ k.label }}</option>
          </select>
          <span class="field-hint">They'll be asked to sign in with Hack Club. Address, birthday and phone need extra permission, which they're asked for.</span>
        </div>
        <div v-else class="field">
          <label>Value</label>
          <input class="input input-sm" :value="f.prefill.value" @input="f.prefill!.value = ($event.target as HTMLInputElement).value" />
        </div>
        <UiSwitch v-if="f.type !== 'hidden' && f.prefill.source !== 'url'" :model-value="!!f.prefill.locked" label="Can't be changed" hint="The server always uses this value." @update:model-value="f.prefill!.locked = $event || undefined" />
      </template>
    </BuilderSection>

    <BuilderSection title="Logic" :open="!!f.showIf" :hint="f.showIf ? 'conditional' : ''">
      <p class="muted small">Show this {{ input ? "question" : "block" }} only when…</p>
      <BuilderRuleEditor :model-value="f.showIf" :sources="sources" @update:model-value="set('showIf', $event)" />
    </BuilderSection>

    <BuilderSection v-if="isQuizzable(f.type)" title="Quiz" :open="!!f.correct?.length">
      <template v-if="f.options && hasOptions(f.type)">
        <p class="muted small">Correct {{ f.type === "multi_choice" ? "answers (all of them)" : "answer" }}: worth 1 point in {{ pipeRef("score") }}.</p>
        <label v-for="o in f.options" :key="o.id" class="check"><input :type="f.type === 'multi_choice' ? 'checkbox' : 'radio'" :name="`correct-${f.id}`" :checked="f.correct?.includes(o.id)" @click="toggleCorrect(o.id)" /> {{ o.label }}</label>
      </template>
      <div v-else-if="f.type === 'yes_no'" class="field">
        <label>Correct answer</label>
        <select class="select select-sm" :value="f.correct?.[0] ?? ''" @change="set('correct', ($event.target as HTMLSelectElement).value ? [($event.target as HTMLSelectElement).value] : [])">
          <option value="">No correct answer</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </div>
      <div v-else class="field">
        <label>Accepted answers</label>
        <input v-model.lazy="correctText" class="input input-sm" placeholder="Separate with commas" />
        <span class="field-hint">Case doesn't matter.</span>
      </div>
    </BuilderSection>

    <BuilderSection v-if="reviewable && input" title="Reviewing" :open="!!f.scored">
      <UiSwitch :model-value="!!f.scored" label="Reviewers score this answer" hint="Half-star ratings; the weighted average is each reviewer's overall score." @update:model-value="set('scored', $event)" />
      <template v-if="f.scored">
        <div class="field"><label>What to look for</label><textarea class="textarea" rows="2" style="min-height: 0" :value="f.rubric ?? ''" @input="set('rubric', ($event.target as HTMLTextAreaElement).value)" /></div>
        <div class="field">
          <label>Weight</label>
          <UiSeg :model-value="f.weight ?? 1" :options="[{ value: 1, label: '×1' }, { value: 2, label: '×2' }, { value: 3, label: '×3' }]" @update:model-value="set('weight', $event === 1 ? undefined : $event)" />
        </div>
      </template>
      <UiSwitch :model-value="!!f.identifying" label="Could identify them" hint="Folded away in blind review. Emails, links and uploads always are." @update:model-value="set('identifying', $event)" />
    </BuilderSection>
  </div>
</template>

<style>
.fp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  background: var(--surface);
  z-index: 2;
}
.fp-icon {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}
</style>
