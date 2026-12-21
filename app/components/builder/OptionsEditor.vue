<script setup lang="ts">
// Edit a list of options: labels, order (drag), pictures, quiz points, paste many at once.
import type { FieldOption } from "#shared/forms/types";
import { VueDraggable } from "vue-draggable-plus";
import { opt } from "#shared/forms/fields";

const model = defineModel<FieldOption[]>({ required: true });
const props = withDefaults(defineProps<{ label?: string; images?: boolean; points?: boolean; addLabel?: string; multiline?: boolean }>(), { label: "Options", images: false, points: false, addLabel: "Add option", multiline: false });
const showImages = ref(model.value.some((o) => o.image));
const bulk = ref(false);
const bulkText = ref("");
const list = ref<HTMLElement | null>(null);

function add() {
  model.value = [...model.value, opt(`${props.label === "Rows" ? "Row" : props.label === "Columns" ? "Column" : "Option"} ${model.value.length + 1}`)];
  nextTick(() => {
    const inputs = list.value?.querySelectorAll<HTMLInputElement>("input.opt-label");
    inputs?.[inputs.length - 1]?.select();
  });
}
function update(i: number, p: Partial<FieldOption>) {
  const next = [...model.value];
  const o = { ...next[i]!, ...p };
  if (!o.image) delete o.image;
  if (!o.points) delete o.points;
  next[i] = o;
  model.value = next;
}
function remove(i: number) {
  model.value = model.value.filter((_, j) => j !== i);
}
function onEnter(i: number, e: KeyboardEvent) {
  if (props.multiline) return;
  e.preventDefault();
  if (i === model.value.length - 1) add();
  else list.value?.querySelectorAll<HTMLInputElement>("input.opt-label")[i + 1]?.focus();
}
// Pasting several lines into one option splits them into many.
function onPaste(i: number, e: ClipboardEvent) {
  const text = e.clipboardData?.getData("text") ?? "";
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return;
  e.preventDefault();
  const next = [...model.value];
  next.splice(i, 1, { ...next[i]!, label: lines[0]! }, ...lines.slice(1).map(opt));
  model.value = next;
}
function openBulk() {
  bulkText.value = model.value.map((o) => o.label).join("\n");
  bulk.value = true;
}
function saveBulk() {
  const lines = bulkText.value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Keep ids (and so answers) for labels that didn't change position.
  model.value = lines.map((label, i) => {
    const same = model.value.find((o) => o.label === label);
    return same ? { ...same, label } : model.value[i] && !lines.includes(model.value[i]!.label) ? { ...model.value[i]!, label } : opt(label);
  });
  bulk.value = false;
}
</script>

<template>
  <div class="field">
    <div class="brow">
      <span class="field-label">{{ label }}</span>
      <span class="row" style="gap: 2px">
        <button v-if="images" type="button" class="btn btn-ghost btn-sm" :aria-pressed="showImages" @click="showImages = !showImages">{{ showImages ? "Hide pictures" : "Pictures" }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="openBulk">Bulk edit</button>
      </span>
    </div>
    <div ref="list">
      <VueDraggable v-model="model" handle=".opt-handle" :animation="150" class="opts">
        <div v-for="(o, i) in model" :key="o.id" class="opt">
          <div class="row">
            <span class="opt-handle" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
            <textarea v-if="multiline" class="textarea opt-label" rows="2" :value="o.label" :aria-label="`${label} ${i + 1}`" style="min-height: 0" @input="update(i, { label: ($event.target as HTMLTextAreaElement).value })" />
            <input v-else class="input input-sm opt-label grow" :value="o.label" :aria-label="`${label} ${i + 1}`" @input="update(i, { label: ($event.target as HTMLInputElement).value })" @keydown.enter="onEnter(i, $event)" @paste="onPaste(i, $event)" />
            <input
              v-if="points"
              class="input input-sm"
              type="number"
              style="width: 58px"
              :value="o.points ?? ''"
              placeholder="pts"
              :aria-label="`Points for ${o.label}`"
              title="Quiz points when picked"
              @input="update(i, { points: Number(($event.target as HTMLInputElement).value) || undefined })"
            />
            <button type="button" class="btn btn-ghost btn-sm btn-icon" :aria-label="`Remove ${o.label}`" :disabled="model.length <= 1" @click="remove(i)">✕</button>
          </div>
          <BuilderImageInput v-if="images && showImages" :model-value="o.image" placeholder="Picture URL" @update:model-value="update(i, { image: $event })" />
        </div>
      </VueDraggable>
    </div>
    <button type="button" class="btn btn-sm" style="align-self: flex-start" @click="add">+ {{ addLabel }}</button>
    <span v-if="!multiline" class="field-hint">Tip: paste a list to add many at once.</span>
    <UiModal v-model:open="bulk" :title="`Edit ${label.toLowerCase()}`" :width="460">
      <div class="field">
        <label>One per line</label>
        <textarea v-model="bulkText" class="textarea" rows="10" />
      </div>
      <template #footer>
        <button class="btn" @click="bulk = false">Cancel</button>
        <button class="btn btn-primary" @click="saveBulk">Save</button>
      </template>
    </UiModal>
  </div>
</template>

<style>
.opts {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.opt {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.opt-handle {
  cursor: grab;
  color: var(--muted);
  font-size: 11px;
  letter-spacing: -2px;
  padding: 0 2px;
  user-select: none;
}
</style>
