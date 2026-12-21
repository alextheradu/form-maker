<script setup lang="ts">
const model = defineModel<string>({ required: true });
defineProps<{ label?: string }>();
const hex6 = computed(() => {
  const v = model.value?.trim() ?? "";
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{8}$/i.test(v)) return v.slice(0, 7);
  if (/^#[0-9a-f]{3}$/i.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return "#000000";
});
function pick(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  // Keep an existing alpha suffix when picking a new color.
  const alpha = /^#[0-9a-f]{8}$/i.test(model.value) ? model.value.slice(7) : "";
  model.value = v + alpha;
}
</script>

<template>
  <div class="ui-color">
    <label v-if="label" class="field-label">{{ label }}</label>
    <div class="ui-color-row">
      <span class="ui-color-swatch" :style="{ background: model }">
        <input type="color" :value="hex6" :aria-label="label ?? 'Color'" @input="pick" />
      </span>
      <input v-model.lazy="model" class="input input-sm mono" spellcheck="false" />
    </div>
  </div>
</template>

<style>
.ui-color {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.ui-color-row {
  display: flex;
  gap: 6px;
  align-items: center;
}
.ui-color-swatch {
  position: relative;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background-image: linear-gradient(45deg, #ddd 25%, transparent 25%), linear-gradient(-45deg, #ddd 25%, transparent 25%);
  overflow: hidden;
}
.ui-color-swatch input {
  position: absolute;
  inset: -4px;
  opacity: 0;
  cursor: pointer;
}
</style>
