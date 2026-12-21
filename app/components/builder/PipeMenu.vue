<script setup lang="ts">
// "Insert answer" menu for {{piping}}.
import type { FormDefinition } from "#shared/forms/types";
const props = defineProps<{ def: FormDefinition }>();
const emit = defineEmits<{ insert: [string] }>();
const groups = computed(() => {
  const map = new Map<string, { token: string; label: string }[]>();
  for (const t of pipeTokens(props.def)) map.set(t.group, [...(map.get(t.group) ?? []), t]);
  return [...map.entries()];
});
</script>

<template>
  <UiMenu align="right" label="Insert an answer">
    <template #trigger="{ toggle }">
      <button type="button" class="btn btn-ghost btn-sm" title="Insert an answer ({{piping}})" @click.stop="toggle">{ }</button>
    </template>
    <div style="max-height: 280px; overflow: auto; min-width: 220px">
      <template v-for="[g, items] in groups" :key="g">
        <div class="section-title" style="padding: 6px 10px 2px">{{ g }}</div>
        <button v-for="t in items" :key="t.token" type="button" @click="emit('insert', t.token)">
          <span class="grow ellipsis">{{ t.label }}</span><code class="tiny muted">{{ t.token }}</code>
        </button>
      </template>
    </div>
  </UiMenu>
</template>
