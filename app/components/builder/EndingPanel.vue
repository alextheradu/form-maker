<script setup lang="ts">
import type { Ending, FormDefinition } from "#shared/forms/types";

const props = defineProps<{ ending: Ending; def: FormDefinition }>();
const emit = defineEmits<{ remove: [] }>();
const e = computed(() => props.ending);
function set<K extends keyof Ending>(key: K, value: Ending[K] | undefined | "" | false) {
  const t = props.ending as Record<string, unknown>;
  if (value === undefined || value === "" || value === false) delete t[key];
  else t[key] = value;
}
const sources = computed(() => ruleSources(props.def, { everything: true }));
</script>

<template>
  <div class="fp">
    <div class="fp-head">
      <span class="fp-icon" aria-hidden="true">✓</span>
      <strong class="grow">Ending</strong>
      <button type="button" class="btn btn-ghost btn-sm btn-icon btn-danger" title="Delete ending" aria-label="Delete ending" @click="emit('remove')">🗑</button>
    </div>
    <BuilderSection title="Content">
      <BuilderTextArea :model-value="e.title" :def="def" label="Title" :rows="1" @update:model-value="ending.title = $event ?? ''" />
      <BuilderTextArea :model-value="e.body" :def="def" label="Message" :rows="4" hint="Markdown and {{piping}} work, e.g. Thanks {{name}}!" @update:model-value="set('body', $event)" />
      <BuilderImageInput :model-value="e.image" label="Image" @update:model-value="set('image', $event)" />
      <UiSwitch :model-value="!!e.showScore" label="Show their quiz score" @update:model-value="set('showScore', $event)" />
    </BuilderSection>
    <BuilderSection title="When to show it" :open="!!e.showIf">
      <p class="muted small">Picked when a page jumps here, or automatically when this matches. Endings without conditions are the fallback.</p>
      <BuilderRuleEditor :model-value="e.showIf" :sources="sources" @update:model-value="set('showIf', $event)" />
    </BuilderSection>
    <BuilderSection title="Button and redirect" :open="!!(e.redirectUrl || e.buttonUrl)">
      <div class="bgrid">
        <div class="field"><label>Button label</label><input class="input input-sm" :value="e.buttonLabel ?? ''" placeholder="Continue" @input="set('buttonLabel', ($event.target as HTMLInputElement).value)" /></div>
        <div class="field"><label>Button link</label><input class="input input-sm" :value="e.buttonUrl ?? ''" placeholder="https://" @change="set('buttonUrl', ($event.target as HTMLInputElement).value.trim())" /></div>
      </div>
      <div class="field">
        <label>Redirect to</label>
        <input class="input input-sm" :value="e.redirectUrl ?? ''" placeholder="https://example.com/thanks?name={{name}}" @change="set('redirectUrl', ($event.target as HTMLInputElement).value.trim())" />
        <span class="field-hint">Answers you pipe in are URL-encoded.</span>
      </div>
      <BuilderNum v-if="e.redirectUrl" :model-value="e.redirectDelay" label="Seconds to wait first" :min="0" :max="60" placeholder="0 (straight away)" @update:model-value="set('redirectDelay', $event)" />
    </BuilderSection>
  </div>
</template>
