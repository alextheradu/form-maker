<script setup lang="ts">
// Label/help/body text with a {{piping}} insert menu that drops the token at the cursor.
import type { FormDefinition } from "#shared/forms/types";
const model = defineModel<string | undefined>();
withDefaults(defineProps<{ label?: string; def: FormDefinition; rows?: number; placeholder?: string; hint?: string }>(), { rows: 2 });
const el = ref<HTMLTextAreaElement | null>(null);
function insert(token: string) {
  const t = el.value;
  const cur = model.value ?? "";
  if (!t) return (model.value = cur + token);
  const s = t.selectionStart ?? cur.length;
  const e = t.selectionEnd ?? cur.length;
  model.value = cur.slice(0, s) + token + cur.slice(e);
  nextTick(() => {
    t.focus();
    t.setSelectionRange(s + token.length, s + token.length);
  });
}
</script>

<template>
  <div class="field">
    <div class="brow">
      <label v-if="label" class="field-label">{{ label }}</label>
      <BuilderPipeMenu :def="def" @insert="insert" />
    </div>
    <textarea ref="el" class="textarea" :rows="rows" :value="model ?? ''" :placeholder="placeholder" style="min-height: 0" @input="model = ($event.target as HTMLTextAreaElement).value" />
    <span v-if="hint" class="field-hint">{{ hint }}</span>
  </div>
</template>
