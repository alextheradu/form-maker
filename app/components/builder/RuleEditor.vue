<script setup lang="ts">
// Conditions: "when [source] [op] [value]", all or any of them.
import type { Condition, ConditionOp, Rule } from "#shared/forms/types";
import type { RuleSource } from "~/utils/builder";

const props = withDefaults(defineProps<{ modelValue?: Rule; sources: RuleSource[]; addLabel?: string; keepEmpty?: boolean }>(), { addLabel: "Add a condition", keepEmpty: false });
const emit = defineEmits<{ "update:modelValue": [Rule | undefined] }>();
const conds = computed(() => props.modelValue?.conditions ?? []);
const match = computed(() => props.modelValue?.match ?? "all");

function commit(conditions: Condition[], m = match.value) {
  emit("update:modelValue", conditions.length || props.keepEmpty ? { match: m, conditions } : undefined);
}
const sourceOf = (c: Condition) => (c.source.startsWith("url:") ? { value: c.source, label: "Link parameter", group: "Link", kind: "text" as const } : props.sources.find((s) => s.value === c.source));
const groups = computed(() => {
  const map = new Map<string, RuleSource[]>();
  for (const s of props.sources) map.set(s.group, [...(map.get(s.group) ?? []), s]);
  return [...map.entries()];
});
function add() {
  const s = props.sources[0];
  if (!s) return commit([...conds.value, { source: "url:ref", op: "equals", value: "" }]);
  const op = opsFor(s.kind)[0]!;
  commit([...conds.value, { source: s.value, op, ...(opNeedsValue(op) ? { value: s.options?.[0]?.id ?? "" } : {}) }]);
}
function setSource(i: number, value: string) {
  const s = value === "url:" ? null : props.sources.find((x) => x.value === value);
  const kind = s?.kind ?? "text";
  const op = opsFor(kind)[0]!;
  const next = [...conds.value];
  next[i] = { source: value === "url:" ? "url:ref" : value, op, ...(opNeedsValue(op) ? { value: s?.options?.[0]?.id ?? "" } : {}) };
  commit(next);
}
function patch(i: number, p: Partial<Condition>) {
  const next = [...conds.value];
  const c = { ...next[i]!, ...p };
  if (!opNeedsValue(c.op)) delete c.value;
  else c.value ??= "";
  next[i] = c;
  commit(next);
}
function remove(i: number) {
  commit(conds.value.filter((_, j) => j !== i));
}
const urlParam = (c: Condition) => c.source.slice(4);
const cleanParam = (v: string) => v.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 64) || "ref";
</script>

<template>
  <div class="rule">
    <div v-if="conds.length > 1" class="row small">
      <span class="muted">Match</span>
      <UiSeg :model-value="match" :options="[{ value: 'all', label: 'all' }, { value: 'any', label: 'any' }]" @update:model-value="commit(conds, $event as 'all' | 'any')" />
      <span class="muted">of these</span>
    </div>
    <div v-for="(c, i) in conds" :key="i" class="rule-row">
      <div class="row">
        <select class="select select-sm grow" :value="c.source.startsWith('url:') ? 'url:' : c.source" aria-label="Question" @change="setSource(i, ($event.target as HTMLSelectElement).value)">
          <option v-if="!sourceOf(c)" :value="c.source">Missing question</option>
          <optgroup v-for="[g, items] in groups" :key="g" :label="g">
            <option v-for="s in items" :key="s.value" :value="s.value">{{ s.label }}</option>
          </optgroup>
          <optgroup label="Link">
            <option value="url:">Link parameter (?name=)</option>
          </optgroup>
        </select>
        <button type="button" class="btn btn-ghost btn-sm btn-icon" aria-label="Remove condition" @click="remove(i)">✕</button>
      </div>
      <input v-if="c.source.startsWith('url:')" class="input input-sm mono" :value="urlParam(c)" placeholder="param name" aria-label="Link parameter name" @change="patch(i, { source: `url:${cleanParam(($event.target as HTMLInputElement).value)}` })" />
      <div class="row">
        <select class="select select-sm" style="width: auto; flex-shrink: 0" :value="c.op" aria-label="Comparison" @change="patch(i, { op: ($event.target as HTMLSelectElement).value as ConditionOp })">
          <option v-for="op in opsFor(sourceOf(c)?.kind ?? 'text')" :key="op" :value="op">{{ opLabel(op, sourceOf(c)?.kind ?? "text") }}</option>
        </select>
        <template v-if="opNeedsValue(c.op)">
          <select v-if="sourceOf(c)?.options" class="select select-sm grow" :value="c.value" aria-label="Value" @change="patch(i, { value: ($event.target as HTMLSelectElement).value })">
            <option v-for="o in sourceOf(c)!.options" :key="o.id" :value="o.id">{{ o.label }}</option>
          </select>
          <input
            v-else
            class="input input-sm grow"
            :type="sourceOf(c)?.kind === 'number' ? 'number' : sourceOf(c)?.kind === 'date' ? 'date' : 'text'"
            :value="c.value"
            placeholder="value"
            aria-label="Value"
            @input="patch(i, { value: ($event.target as HTMLInputElement).value })"
          />
        </template>
      </div>
      <div v-if="i < conds.length - 1" class="rule-join">{{ match === "all" ? "and" : "or" }}</div>
    </div>
    <button type="button" class="btn btn-sm" style="align-self: flex-start" @click="add">+ {{ addLabel }}</button>
  </div>
</template>

<style>
.rule {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rule-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-2);
  position: relative;
}
.rule-join {
  position: absolute;
  bottom: -14px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 99px;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  padding: 0 6px;
  color: var(--muted);
  z-index: 1;
}
</style>
