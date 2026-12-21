<script setup lang="ts">
const { pending } = useConfirm();
const text = ref("");
watch(pending, (p) => {
  text.value = p?.input?.value ?? "";
});
const open = computed({
  get: () => !!pending.value,
  set: (v) => {
    if (!v) answer(null);
  },
});
function answer(v: string | boolean | null) {
  const p = pending.value;
  pending.value = null;
  if (!p) return;
  p.resolve(p.input ? (v === null || v === false ? null : text.value) : !!v);
}
</script>

<template>
  <UiModal v-model:open="open" :title="pending?.title" :width="440">
    <div class="stack">
      <p v-if="pending?.body" class="text-2" style="white-space: pre-line">{{ pending.body }}</p>
      <div v-if="pending?.input" class="field">
        <label>{{ pending.input.label }}</label>
        <input v-model="text" class="input" :placeholder="pending.input.placeholder" autofocus @keydown.enter="answer(true)" />
      </div>
    </div>
    <template #footer>
      <button class="btn" @click="answer(null)">Cancel</button>
      <button class="btn" :class="pending?.danger ? 'btn-danger' : 'btn-primary'" @click="answer(true)">{{ pending?.confirm ?? "OK" }}</button>
    </template>
  </UiModal>
</template>
