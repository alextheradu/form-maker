<script setup lang="ts">
const open = defineModel<boolean>("open", { default: false });
const props = withDefaults(defineProps<{ title?: string; width?: number; dismissable?: boolean }>(), { width: 520, dismissable: true });
const close = () => {
  if (props.dismissable) open.value = false;
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === "Escape" && open.value) {
    e.stopPropagation();
    close();
  }
};
onMounted(() => window.addEventListener("keydown", onKey, true));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey, true));
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="modal-backdrop" @mousedown.self="close">
        <div class="modal" role="dialog" aria-modal="true" :aria-label="title" :style="{ width: `min(${width}px, calc(100vw - 24px))` }">
          <header v-if="title || $slots.header" class="modal-head">
            <slot name="header"><h2>{{ title }}</h2></slot>
            <button v-if="dismissable" class="btn btn-ghost btn-sm btn-icon" aria-label="Close" @click="close">✕</button>
          </header>
          <div class="modal-body"><slot /></div>
          <footer v-if="$slots.footer" class="modal-foot"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(17, 17, 24, 0.45);
  display: grid;
  place-items: center;
  padding: 12px;
  backdrop-filter: blur(2px);
}
.modal {
  background: var(--surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  max-height: calc(100vh - 24px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 0;
}
.modal-body {
  padding: 16px 20px 20px;
  overflow: auto;
}
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.15s;
}
.modal-enter-active .modal,
.modal-leave-active .modal {
  transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.2);
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from .modal {
  transform: scale(0.96) translateY(8px);
}
</style>
