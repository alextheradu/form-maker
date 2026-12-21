<script setup lang="ts">
// Values worked out from answers, used in text, rules and endings.
import { formulaError, formulaNames } from "#shared/forms/calc";
import { newId } from "#shared/forms/fields";

const open = defineModel<boolean>("open", { default: false });
const editor = useEditor();
const variables = computed(() => (editor.def.value.variables ??= []));
const names = computed(() => pipeTokens(editor.def.value).filter((t) => t.group === "Answers").map((t) => t.token.slice(2, -2)));
const known = computed(() => new Set([...names.value, ...variables.value.map((v) => v.name), "score", "true", "false"]));
function problem(formula: string) {
  if (!formula) return undefined;
  const unknown = formulaNames(formula).find((n) => !known.value.has(n) && !/^(hca|url)\./.test(n));
  return formulaError(formula) ?? (unknown ? `There's no answer called ${unknown}` : undefined);
}
const add = () => variables.value.push({ id: newId("v_"), name: `value_${variables.value.length + 1}`, formula: "" });
const setName = (i: number, raw: string) => (variables.value[i]!.name = raw.trim().replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "_$1") || `value_${i + 1}`);
</script>

<template>
  <UModal v-model:open="open" title="Calculations" description="Work out totals, scores or text from the answers, then use them anywhere you can insert an answer." :ui="{ content: 'max-w-2xl', footer: 'justify-between' }">
    <template #body>
      <div class="grid gap-3">
        <div v-for="(v, i) in variables" :key="v.id" class="grid grid-cols-[10rem_1fr_auto] items-start gap-2">
          <UInput :model-value="v.name" class="font-mono" aria-label="Name" @change="setName(i, ($event.target as HTMLInputElement).value)" />
          <UFormField :error="problem(v.formula)"><UInput v-model="v.formula" class="font-mono" placeholder="price * quantity" aria-label="Formula" /></UFormField>
          <UButton color="neutral" variant="ghost" icon="i-lucide-trash-2" :aria-label="`Delete ${v.name}`" @click="variables.splice(i, 1)" />
        </div>
        <p v-if="!variables.length" class="py-6 text-center text-sm text-muted">No calculations yet</p>
        <div class="rounded-md bg-elevated/60 p-3 text-xs text-muted">
          <p>Formulas use <code>+ - * / ^</code>, comparisons, and functions like <code>if(score > 5, "Pass", "Fail")</code>, <code>sum</code>, <code>round</code>, <code>min</code>, <code>max</code> and <code>concat</code>.</p>
          <p v-if="names.length" class="mt-1.5">Answers you can use: <template v-for="(n, i) in names" :key="n"><code>{{ n }}</code>{{ i < names.length - 1 ? ", " : "" }}</template></p>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" icon="i-lucide-plus" label="Add calculation" @click="add" />
      <UButton label="Done" @click="open = false" />
    </template>
  </UModal>
</template>
