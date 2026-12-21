<script setup lang="ts">
import type { FormDefinition, Welcome } from "#shared/forms/types";

const props = defineProps<{ def: FormDefinition }>();
const w = computed<Welcome>(() => props.def.welcome ?? { enabled: false });
function set<K extends keyof Welcome>(key: K, value: Welcome[K] | undefined | "") {
  const next = { ...w.value } as Record<string, unknown>;
  if (value === undefined || value === "") delete next[key];
  else next[key] = value;
  props.def.welcome = next as Welcome;
}
</script>

<template>
  <div class="fp">
    <div class="fp-head">
      <span class="fp-icon" aria-hidden="true">👋</span>
      <strong class="grow">Welcome screen</strong>
    </div>
    <BuilderSection title="Welcome screen">
      <UiSwitch :model-value="w.enabled" label="Show a welcome screen first" hint="A cover with a start button before the first question." @update:model-value="set('enabled', $event)" />
      <template v-if="w.enabled">
        <BuilderTextArea :model-value="w.title" :def="def" label="Title" :rows="1" placeholder="Uses the form title" @update:model-value="set('title', $event)" />
        <BuilderTextArea :model-value="w.body" :def="def" label="Text" :rows="4" placeholder="Uses the form description" @update:model-value="set('body', $event)" />
        <BuilderImageInput :model-value="w.image" label="Image" @update:model-value="set('image', $event)" />
        <div class="field"><label>Button</label><input class="input input-sm" :value="w.buttonLabel ?? ''" placeholder="Start" @input="set('buttonLabel', ($event.target as HTMLInputElement).value)" /></div>
      </template>
    </BuilderSection>
  </div>
</template>
