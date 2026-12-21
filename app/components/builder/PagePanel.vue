<script setup lang="ts">
// Properties of a page: title, description, button label, image, visibility rule and jumps.
import type { FormDefinition, FormPage, Jump } from "#shared/forms/types";

const props = defineProps<{ page: FormPage; def: FormDefinition; index: number }>();
const emit = defineEmits<{ duplicate: []; remove: [] }>();
const p = computed(() => props.page);
function set<K extends keyof FormPage>(key: K, value: FormPage[K] | undefined | "") {
  const t = props.page as Record<string, unknown>;
  if (value === undefined || value === "") delete t[key];
  else t[key] = value;
}
const showSources = computed(() => ruleSources(props.def, { pageId: p.value.id }));
const jumpSources = computed(() => ruleSources(props.def, { pageId: p.value.id, includePage: true }));
const later = computed(() => props.def.pages.slice(props.index + 1).map((pg, i) => ({ id: pg.id, label: `Page ${props.index + i + 2}${pg.title ? ` · ${pg.title}` : ""}` })));
const endings = computed(() => props.def.endings ?? []);
const jumps = computed(() => p.value.jumps ?? []);
function addJump() {
  const to = later.value[0]?.id ?? (endings.value[0] ? `end:${endings.value[0].id}` : "submit");
  set("jumps", [...jumps.value, { match: "all", conditions: [], to }]);
}
function updateJump(i: number, j: Partial<Jump>) {
  const next = [...jumps.value];
  next[i] = { ...next[i]!, ...j };
  set("jumps", next);
}
function removeJump(i: number) {
  const next = jumps.value.filter((_, k) => k !== i);
  set("jumps", next.length ? next : undefined);
}
function moveJump(i: number, d: number) {
  const next = [...jumps.value];
  const [x] = next.splice(i, 1);
  next.splice(i + d, 0, x!);
  set("jumps", next);
}
</script>

<template>
  <div class="fp">
    <div class="fp-head">
      <span class="fp-icon" aria-hidden="true">▤</span>
      <strong class="grow">Page {{ index + 1 }}</strong>
      <button type="button" class="btn btn-ghost btn-sm btn-icon" title="Duplicate page" aria-label="Duplicate page" @click="emit('duplicate')">⧉</button>
      <button type="button" class="btn btn-ghost btn-sm btn-icon btn-danger" :disabled="def.pages.length <= 1" title="Delete page" aria-label="Delete page" @click="emit('remove')">🗑</button>
    </div>
    <BuilderSection title="Page">
      <div class="field"><label>Title</label><input class="input input-sm" :value="p.title ?? ''" placeholder="Optional" @input="set('title', ($event.target as HTMLInputElement).value)" /></div>
      <BuilderTextArea :model-value="p.description" :def="def" label="Description" placeholder="Optional" @update:model-value="set('description', $event)" />
      <div class="field"><label>Next button</label><input class="input input-sm" :value="p.nextLabel ?? ''" placeholder="Next" @input="set('nextLabel', ($event.target as HTMLInputElement).value)" /></div>
      <BuilderImageInput :model-value="p.image" label="Image" @update:model-value="set('image', $event)" />
      <span class="field-hint">Shown above the page, or in the side panel with the split layout.</span>
    </BuilderSection>
    <BuilderSection title="Show this page" :open="!!p.showIf" :hint="p.showIf ? 'conditional' : 'always'">
      <p class="muted small">Only show this page when…</p>
      <BuilderRuleEditor :model-value="p.showIf" :sources="showSources" @update:model-value="set('showIf', $event)" />
    </BuilderSection>
    <BuilderSection title="After this page" :open="!!p.jumps?.length" :hint="p.jumps?.length ? `${p.jumps.length} jump${p.jumps.length > 1 ? 's' : ''}` : 'next page'">
      <p class="muted small">The first jump that matches wins; otherwise they go to the next page. Jumps only go forward.</p>
      <div v-for="(j, i) in jumps" :key="i" class="jump">
        <div class="brow">
          <strong class="small">Jump {{ i + 1 }}</strong>
          <span class="row" style="gap: 2px">
            <button type="button" class="btn btn-ghost btn-sm btn-icon" :disabled="i === 0" aria-label="Move up" @click="moveJump(i, -1)">↑</button>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" :disabled="i === jumps.length - 1" aria-label="Move down" @click="moveJump(i, 1)">↓</button>
            <button type="button" class="btn btn-ghost btn-sm btn-icon" aria-label="Remove jump" @click="removeJump(i)">✕</button>
          </span>
        </div>
        <BuilderRuleEditor :model-value="j" :sources="jumpSources" keep-empty add-label="Add a condition" @update:model-value="updateJump(i, { match: $event?.match ?? 'all', conditions: $event?.conditions ?? [] })" />
        <p v-if="!j.conditions.length" class="muted tiny">No conditions: always jumps.</p>
        <div class="field">
          <label>Go to</label>
          <select class="select select-sm" :value="j.to" @change="updateJump(i, { to: ($event.target as HTMLSelectElement).value })">
            <optgroup v-if="later.length" label="Pages">
              <option v-for="l in later" :key="l.id" :value="l.id">{{ l.label }}</option>
            </optgroup>
            <optgroup v-if="endings.length" label="Endings">
              <option v-for="e in endings" :key="e.id" :value="`end:${e.id}`">Submit → {{ e.title }}</option>
            </optgroup>
            <option value="submit">Submit</option>
            <option v-if="!later.some((l) => l.id === j.to) && !j.to.startsWith('end:') && j.to !== 'submit'" :value="j.to">⚠ A page before this one</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-sm" style="align-self: flex-start" @click="addJump">+ Add a jump</button>
    </BuilderSection>
  </div>
</template>

