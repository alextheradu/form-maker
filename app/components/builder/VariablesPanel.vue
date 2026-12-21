<script setup lang="ts">
// Calculated variables: name = formula, usable in rules, other formulas and {{v.name}}.
import type { FormDefinition, Variable } from "#shared/forms/types";
import { FUNCTION_NAMES, formulaError, formulaNames } from "#shared/forms/calc";
import { isInput, newId } from "#shared/forms/fields";

const props = defineProps<{ def: FormDefinition }>();
const vars = computed(() => props.def.variables ?? []);
const known = computed(() => {
  const names = new Set<string>(["score"]);
  for (const f of props.def.pages.flatMap((p) => p.fields)) if (isInput(f.type) && f.ref) names.add(f.ref);
  for (const v of vars.value) names.add(v.name);
  return names;
});
const refs = computed(() => props.def.pages.flatMap((p) => p.fields).filter((f) => isInput(f.type) && f.ref));
function add() {
  let n = vars.value.length + 1;
  while (vars.value.some((v) => v.name === `total${n === 1 ? "" : n}`)) n++;
  props.def.variables = [...vars.value, { id: newId("v_"), name: n === 1 ? "total" : `total${n}`, formula: "0" }];
}
function update(i: number, p: Partial<Variable>) {
  const next = [...vars.value];
  next[i] = { ...next[i]!, ...p };
  props.def.variables = next;
}
function remove(i: number) {
  const next = vars.value.filter((_, k) => k !== i);
  props.def.variables = next.length ? next : undefined;
}
const problem = (v: Variable) => formulaError(v.formula) ?? (formulaNames(v.formula).filter((n) => !known.value.has(n) && !n.startsWith("hca.") && !n.startsWith("url.")).map((n) => `Unknown name “${n}”`)[0] ?? null);
const cleanName = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "_$1").slice(0, 40) || "value";
</script>

<template>
  <div class="fp">
    <div class="fp-head">
      <span class="fp-icon" aria-hidden="true">ƒ</span>
      <strong class="grow">Calculations</strong>
    </div>
    <BuilderSection title="Variables">
      <p class="muted small">Work things out from answers: totals, scores, labels. Use them in rules, in other formulas and in text as <code>{{ "{" }}{v.name}{{ "}" }}</code>.</p>
      <div v-for="(v, i) in vars" :key="v.id" class="jump">
        <div class="row">
          <input class="input input-sm mono" style="width: 120px" :value="v.name" aria-label="Variable name" @change="update(i, { name: cleanName(($event.target as HTMLInputElement).value) })" />
          <span class="muted">=</span>
          <button type="button" class="btn btn-ghost btn-sm btn-icon" style="margin-left: auto" aria-label="Remove variable" @click="remove(i)">✕</button>
        </div>
        <textarea class="textarea mono" rows="2" style="min-height: 0" :value="v.formula" aria-label="Formula" spellcheck="false" @input="update(i, { formula: ($event.target as HTMLTextAreaElement).value })" />
        <span v-if="problem(v)" class="field-error">{{ problem(v) }}</span>
        <span v-else class="field-hint">✓ Looks good</span>
      </div>
      <button type="button" class="btn btn-sm" style="align-self: flex-start" @click="add">+ Add variable</button>
    </BuilderSection>
    <BuilderSection title="Names you can use" :open="false">
      <div class="names">
        <code>score</code>
        <code v-for="f in refs" :key="f.id" :title="f.label">{{ f.ref }}</code>
        <code v-for="v in vars" :key="v.id">{{ v.name }}</code>
        <code>hca.first_name</code><code>url.param</code>
      </div>
      <span class="field-hint">Choices read as their label; checkboxes as a list; yes/no as true/false.</span>
    </BuilderSection>
    <BuilderSection title="Cheat sheet" :open="false">
      <p class="small">Operators: <code>+ - * / % ^</code>, compare with <code>= != &lt; &lt;= &gt; &gt;=</code>, combine with <code>&amp;&amp; ||</code>. Text goes in "quotes".</p>
      <div class="names"><code v-for="fn in FUNCTION_NAMES" :key="fn">{{ fn }}()</code></div>
      <p class="small muted">Examples: <code>price * qty</code> · <code>if(age &gt;= 18, "adult", "minor")</code> · <code>round(avg(q1, q2, q3), 1)</code> · <code>count(skills)</code></p>
    </BuilderSection>
  </div>
</template>

