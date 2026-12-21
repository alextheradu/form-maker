<script setup lang="ts">
const { toasts, dismiss } = useToast();
</script>

<template>
  <div class="toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" class="toast" :data-kind="t.kind">
        <span class="grow">{{ t.text }}</span>
        <button v-if="t.action" class="toast-action" @click="t.action.run(); dismiss(t.id)">{{ t.action.label }}</button>
        <button class="toast-x" aria-label="Dismiss" @click="dismiss(t.id)">✕</button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style>
.toasts {
  position: fixed;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  pointer-events: none;
}
.toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 260px;
  max-width: min(520px, calc(100vw - 24px));
  padding: 10px 12px 10px 14px;
  border-radius: 10px;
  background: #17171d;
  color: #fff;
  font-size: 13px;
  box-shadow: var(--shadow-lg);
}
.toast[data-kind="error"] {
  background: #b4213a;
}
.toast[data-kind="success"]::before {
  content: "✓";
  color: var(--green);
  font-weight: 700;
}
.toast-action {
  border: 0;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  border-radius: 6px;
  padding: 4px 10px;
  font-weight: 600;
  cursor: pointer;
}
.toast-x {
  border: 0;
  background: none;
  color: rgba(255, 255, 255, 0.6);
  cursor: pointer;
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.2s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
