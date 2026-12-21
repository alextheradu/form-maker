<script setup lang="ts">
import type { Condition, Rule } from "#shared/forms/types";

const props = defineProps<{
  /** What conditions may read here. */
  sources: RuleSource[];
  addLabel?: string;
}>();
const rule = defineModel<Rule | undefined>();
const conditions = computed(() => rule.value?.conditions ?? []);
const byValue = computed(() => new Map(props.sources.map((s) => [s.value, s])));
const sourceItems = computed(() => {
  const groups = new Map<string, { label: string; value: string }[]>();
  for (const s of props.sources) groups.set(s.group, [...(groups.get(s.group) ?? []), { label: s.label, value: s.value }]);
  return [...groups].map(([label, items]) => [{ label, value: "", type: "label" as const }, ...items]);
});
const kindOfSource = (c: Condition) => byValue.value.get(c.source)?.kind ?? "text";
const opItems = (c: Condition) => opsFor(kindOfSource(c)).map((value) => ({ value, label: opLabel(value, kindOfSource(c)) }));

function save(next: Condition[], match = rule.value?.match ?? "all") {
  rule.value = next.length ? { match, conditions: next } : undefined;
}
function patch(i: number, change: Partial<Condition>) {
  save(conditions.value.map((c, x) => (x === i ? { ...c, ...change } : c)));
}
function setSource(i: number, source: string) {
  const s = byValue.value.get(source)!;
  patch(i, { source, op: opsFor(s.kind)[0]!, value: s.options?.[0]?.id ?? "" });
}
function add() {
  const s = props.sources[0];
  if (s) save([...conditions.value, { source: s.value, op: opsFor(s.kind)[0]!, value: s.options?.[0]?.id ?? "" }]);
}
</script>

<template>
  <div class="grid gap-2">
    <div v-for="(c, i) in conditions" :key="i" class="grid gap-1.5 rounded-md border border-default bg-elevated/40 p-2">
      <div class="flex items-center gap-1.5 text-xs text-muted">
        <span v-if="i === 0" class="flex-1">When</span>
        <USelect v-else size="xs" variant="ghost" class="w-20" :model-value="rule!.match ?? 'all'" :items="[{ label: 'and', value: 'all' }, { label: 'or', value: 'any' }]" aria-label="Match" @update:model-value="save(conditions, $event as 'all' | 'any')" />
        <span v-if="i > 0" class="flex-1" />
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Remove condition" @click="save(conditions.filter((_, x) => x !== i))" />
      </div>
      <USelectMenu size="sm" value-key="value" :model-value="c.source" :items="sourceItems" placeholder="Pick a question" aria-label="Question" @update:model-value="setSource(i, $event as string)" />
      <div class="grid grid-cols-2 gap-1.5" :class="{ 'grid-cols-1': !opNeedsValue(c.op) }">
        <USelect size="sm" :model-value="c.op" :items="opItems(c)" aria-label="Comparison" @update:model-value="patch(i, { op: $event })" />
        <template v-if="opNeedsValue(c.op)">
          <USelectMenu v-if="byValue.get(c.source)?.options" size="sm" value-key="id" label-key="label" :model-value="c.value" :items="byValue.get(c.source)!.options!" aria-label="Value" @update:model-value="patch(i, { value: $event as string })" />
          <UInput v-else size="sm" :type="kindOfSource(c) === 'number' ? 'number' : kindOfSource(c) === 'date' ? 'date' : 'text'" :model-value="c.value ?? ''" placeholder="Value" aria-label="Value" @update:model-value="patch(i, { value: String($event) })" />
        </template>
      </div>
      <p v-if="!byValue.has(c.source)" class="text-xs text-error">This question is missing or comes later. Pick another.</p>
    </div>
    <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-plus" :label="conditions.length ? 'Add condition' : (addLabel ?? 'Add condition')" class="justify-self-start" :disabled="!sources.length" @click="add" />
  </div>
</template>
