<script setup lang="ts">
// One question (or layout block): label, help, the input for its type, and its error.
import type { FormField } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";
import { isInput } from "#shared/forms/fields";
import Choice from "./input/Choice.vue";
import Dropdown from "./input/Dropdown.vue";
import Ranking from "./input/Ranking.vue";
import Matrix from "./input/Matrix.vue";
import Scale from "./input/Scale.vue";
import Files from "./input/Files.vue";
import Signature from "./input/Signature.vue";
import Address from "./input/Address.vue";
import Availability from "./input/Availability.vue";
import Timezone from "./input/Timezone.vue";
import { RUN } from "./context";

const props = defineProps<{
  field: FormField;
  modelValue: unknown;
  error?: string | null;
  locked?: boolean;
  number?: number | null;
  /** {{piping}} for labels and help. */
  pipe: (text: string | undefined) => string;
  autofocus?: boolean;
  choiceStyle?: string | null;
}>();
const emit = defineEmits<{ "update:modelValue": [unknown]; picked: []; enter: []; blur: [] }>();
const run = inject(RUN)!;
const inputId = `fwf-${props.field.id}`;
const errId = `${inputId}-err`;
const f = computed(() => props.field);
const value = computed({ get: () => props.modelValue, set: (v) => emit("update:modelValue", v) });
const str = computed(() => (typeof props.modelValue === "string" || typeof props.modelValue === "number" ? String(props.modelValue) : ""));
const label = computed(() => renderMarkdown(props.pipe(f.value.label)));
const help = computed(() => (f.value.help ? renderMarkdown(props.pipe(f.value.help)) : ""));
const hasInput = computed(() => isInput(f.value.type) && f.value.type !== "hidden");
const describedBy = computed(() => [props.error ? errId : "", f.value.help ? `${inputId}-help` : ""].filter(Boolean).join(" ") || undefined);

const special = ref<{ key: (k: string) => void } | null>(null);
defineExpose({
  key: (k: string) => special.value?.key(k),
  focus: () => (document.getElementById(inputId) as HTMLElement | null)?.focus?.(),
});

const textType = computed(() => ({ email: "email", phone: "tel", url: "url", github: "url", number: "number" })[f.value.type as string] ?? "text");
const autocomplete = computed(() => {
  if (f.value.type === "email") return "email";
  if (f.value.type === "phone") return "tel";
  if (f.value.ref === "name" || f.value.ref === "full_name") return "name";
  return "off";
});
function onText(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  if (f.value.type === "number") emit("update:modelValue", v === "" ? "" : Number.isFinite(Number(v)) ? Number(v) : v);
  else emit("update:modelValue", v);
}
const maxLen = computed(() => (f.value.type === "short_text" ? (f.value.max ?? 300) : f.value.type === "long_text" ? (f.value.max ?? 5000) : undefined));

function videoEmbed(src?: string) {
  if (!src) return null;
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(src);
  if (yt) return { kind: "iframe", url: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(src);
  if (vimeo) return { kind: "iframe", url: `https://player.vimeo.com/video/${vimeo[1]}` };
  const loom = /loom\.com\/share\/([\w]+)/.exec(src);
  if (loom) return { kind: "iframe", url: `https://www.loom.com/embed/${loom[1]}` };
  return { kind: "video", url: src };
}
const slider = computed(() => {
  const min = Number.isFinite(f.value.min) ? f.value.min! : 0;
  const max = Number.isFinite(f.value.max) && f.value.max! > min ? f.value.max! : min + 100;
  return { min, max, step: f.value.step && f.value.step > 0 ? f.value.step : 1 };
});
</script>

<template>
  <!-- layout blocks -->
  <div v-if="f.type === 'statement'" class="fw-field fw-statement fw-md" :class="[`size-${f.size ?? 'md'}`, f.width ? `fw-w-${f.width}` : '']" v-html="label" />
  <figure v-else-if="f.type === 'image_block'" class="fw-field fw-image-block" :class="f.width ? `fw-w-${f.width}` : ''" style="margin: 0">
    <img v-if="f.src" :src="f.src" :alt="f.alt ?? ''" loading="lazy" />
    <figcaption v-if="!f.hideLabel && f.label">{{ pipe(f.label) }}</figcaption>
  </figure>
  <div v-else-if="f.type === 'video'" class="fw-field" :class="f.width ? `fw-w-${f.width}` : ''">
    <div v-if="!f.hideLabel && f.label" class="fw-label" style="margin-bottom: 8px">{{ pipe(f.label) }}</div>
    <div v-if="videoEmbed(f.src)" class="fw-video">
      <iframe v-if="videoEmbed(f.src)!.kind === 'iframe'" :src="videoEmbed(f.src)!.url" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" :title="f.label" />
      <video v-else :src="videoEmbed(f.src)!.url" controls playsinline />
    </div>
  </div>
  <hr v-else-if="f.type === 'divider'" class="fw-field fw-divider" />
  <div v-else-if="f.type === 'hidden'" class="fw-field" hidden />

  <!-- questions -->
  <div v-else class="fw-field" :class="[f.width ? `fw-w-${f.width}` : '', { 'fw-invalid': !!error, 'fw-has-input': hasInput }]" :data-field="f.id">
    <div v-if="!f.hideLabel" class="fw-label-wrap">
      <label :id="`${inputId}-label`" class="fw-label" :for="['single_choice', 'multi_choice', 'consent', 'yes_no', 'scale', 'rating', 'ranking', 'matrix', 'availability', 'file', 'signature'].includes(f.type) ? undefined : inputId">
        <span v-if="number" class="fw-number">{{ number }}</span>
        <span class="fw-md" v-html="label" />
        <span v-if="f.required" class="fw-required" aria-hidden="true">*</span>
        <span v-if="f.required" class="sr-only" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">({{ run.labels.required }})</span>
      </label>
      <div v-if="help" :id="`${inputId}-help`" class="fw-help fw-md" v-html="help" />
    </div>

    <template v-if="f.type === 'long_text'">
      <textarea
        :id="inputId"
        class="fw-input"
        :value="str"
        :placeholder="f.placeholder"
        :maxlength="maxLen"
        :disabled="locked"
        :aria-invalid="!!error"
        :aria-describedby="describedBy"
        :autofocus="autofocus"
        @input="onText"
        @blur="emit('blur')"
        @keydown.enter.meta.prevent="emit('enter')"
        @keydown.enter.ctrl.prevent="emit('enter')"
      />
      <div v-if="maxLen && str.length > maxLen * 0.8" class="fw-counter">{{ str.length }} / {{ maxLen }}</div>
    </template>
    <div v-else-if="['short_text', 'email', 'phone', 'url', 'github', 'number'].includes(f.type)" :class="{ 'fw-affix': f.type === 'number' && (f.prefix || f.suffix) }">
      <span v-if="f.type === 'number' && f.prefix" class="fw-affix-part">{{ f.prefix }}</span>
      <input
        :id="inputId"
        class="fw-input"
        :type="textType"
        :value="str"
        :placeholder="f.placeholder"
        :maxlength="maxLen"
        :min="f.type === 'number' ? f.min : undefined"
        :max="f.type === 'number' ? f.max : undefined"
        :step="f.type === 'number' ? (f.step ?? 'any') : undefined"
        :inputmode="f.type === 'number' ? 'decimal' : undefined"
        :autocomplete="autocomplete"
        :disabled="locked"
        :aria-invalid="!!error"
        :aria-describedby="describedBy"
        :autofocus="autofocus"
        @input="onText"
        @blur="emit('blur')"
        @keydown.enter.prevent="emit('enter')"
      />
      <span v-if="f.type === 'number' && f.suffix" class="fw-affix-part">{{ f.suffix }}</span>
    </div>
    <Choice
      v-else-if="['single_choice', 'multi_choice', 'consent'].includes(f.type) && (f.type !== 'consent' || f.options?.length)"
      ref="special"
      v-model="value"
      :field="f"
      :multi="f.type !== 'single_choice'"
      :disabled="locked"
      :input-id="inputId"
      :style-override="choiceStyle"
      @picked="emit('picked')"
    />
    <label v-else-if="f.type === 'consent'" class="fw-choice" :data-selected="modelValue === true || undefined">
      <input :id="inputId" type="checkbox" :checked="modelValue === true" :disabled="locked" @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)" />
      <span class="fw-choice-mark square" />
      <span class="fw-choice-label">I agree</span>
    </label>
    <Dropdown v-else-if="f.type === 'dropdown'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" :invalid="!!error" @picked="emit('picked')" />
    <Scale v-else-if="['scale', 'rating', 'yes_no'].includes(f.type)" ref="special" v-model="value" :field="f" :disabled="locked" :input-id="inputId" @picked="emit('picked')" />
    <div v-else-if="f.type === 'slider'" class="fw-slider">
      <input
        :id="inputId"
        type="range"
        :min="slider.min"
        :max="slider.max"
        :step="slider.step"
        :value="typeof modelValue === 'number' ? modelValue : slider.min"
        :disabled="locked"
        @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
      />
      <span class="fw-slider-value">{{ typeof modelValue === "number" ? `${f.prefix ?? ""}${modelValue}${f.suffix ?? ""}` : "–" }}</span>
    </div>
    <input
      v-else-if="f.type === 'date'"
      :id="inputId"
      class="fw-input"
      type="date"
      :value="str"
      :min="f.minDate"
      :max="f.maxDate"
      :disabled="locked"
      :aria-invalid="!!error"
      @input="onText"
    />
    <input v-else-if="f.type === 'time'" :id="inputId" class="fw-input" type="time" :value="str" :disabled="locked" :aria-invalid="!!error" @input="onText" />
    <div v-else-if="f.type === 'color'" class="fw-color-row">
      <input :id="inputId" type="color" :value="str || '#ec3750'" :disabled="locked" @input="onText" />
      <span v-if="str" class="mono">{{ str }}</span>
      <span v-else style="opacity: 0.6">Pick a color</span>
    </div>
    <Ranking v-else-if="f.type === 'ranking'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Matrix v-else-if="f.type === 'matrix'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Files v-else-if="f.type === 'file'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Signature v-else-if="f.type === 'signature'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Address v-else-if="f.type === 'address'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Availability v-else-if="f.type === 'availability'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" />
    <Timezone v-else-if="f.type === 'timezone'" v-model="value" :field="f" :disabled="locked" :input-id="inputId" :invalid="!!error" />

    <div v-if="locked && hasInput" class="fw-locked-note">Filled in from your Hack Club account</div>
    <div v-if="error" :id="errId" class="fw-error" role="alert">{{ error }}</div>
  </div>
</template>
