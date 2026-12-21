<script setup lang="ts">
// A collapsible group of controls in a side panel.
const props = withDefaults(defineProps<{ title: string; open?: boolean; hint?: string }>(), { open: true });
const isOpen = ref(props.open);
</script>

<template>
  <section class="bsec" :class="{ open: isOpen }">
    <button type="button" class="bsec-head" :aria-expanded="isOpen" @click="isOpen = !isOpen">
      <span class="bsec-caret" aria-hidden="true">▸</span>
      <span class="grow">{{ title }}</span>
      <span v-if="hint" class="muted tiny">{{ hint }}</span>
      <slot name="aside" />
    </button>
    <div v-if="isOpen" class="bsec-body"><slot /></div>
  </section>
</template>

<style>
.bsec {
  border-bottom: 1px solid var(--border);
}
.bsec-head {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  border: 0;
  background: none;
  padding: 12px 16px;
  font-weight: 650;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}
.bsec-head:hover {
  background: var(--surface-2);
}
.bsec-caret {
  font-size: 10px;
  color: var(--muted);
  transition: transform 0.15s;
}
.bsec.open .bsec-caret {
  transform: rotate(90deg);
}
.bsec-body {
  padding: 2px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.bgrid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.bgrid3 {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
}
.brow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.brange {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.brange-top {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}
.brange input[type="range"] {
  width: 100%;
  accent-color: var(--accent);
}
/* shared by the builder and design tabs */
.b-canvas {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--surface-3);
}
.b-canvas-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface-2);
}
.b-stage {
  flex: 1;
  min-height: 0;
  padding: 14px;
  display: flex;
  justify-content: center;
}
.b-device {
  width: 100%;
  height: 100%;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: var(--shadow);
  background: #fff;
  transition: width 0.2s;
  position: relative;
}
.b-device.mobile {
  width: 390px;
  max-width: 100%;
}
.jump {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.names {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.names code {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 1px 6px;
  font-size: 11px;
}
</style>
