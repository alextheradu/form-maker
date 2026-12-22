<script setup lang="ts">
// Asks for an AI key once, when someone first signs in. Later it opens from the account menu.
const { me, load } = useMe();
const { meta } = useMeta();
const open = defineModel<boolean>("open", { default: false });
const asking = ref(false);
onMounted(() => {
  const ai = me.value?.ai;
  if (me.value?.canCreate && ai && !ai.asked && !ai.ready) asking.value = open.value = true;
});
/** Closing it any way counts as an answer, so nobody is asked twice. */
async function closed() {
  if (!asking.value) return;
  asking.value = false;
  if (!me.value?.ai.asked) await api("/api/me/ai-key", { method: "PUT", toast: false, body: { skip: true } }).then(() => load(true), () => {});
}
async function remove() {
  await api("/api/me/ai-key", { method: "DELETE" });
  await load(true);
  notifySuccess("Key removed");
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" :title="asking ? 'Want to use AI?' : `${meta?.ai.name ?? 'AI'} key`" description="AI can design themes and write whole forms for you. It runs on your own key." :ui="{ footer: 'justify-end' }" @after:leave="closed">
    <template #body>
      <div class="grid gap-4">
        <UAlert v-if="me?.ai.own" color="success" variant="subtle" icon="i-lucide-check" title="Your key is saved" description="Paste a new one to replace it." />
        <p v-else-if="me?.ai.ready" class="text-sm text-muted">You're an admin, so this server's key is used until you add your own.</p>
        <AiKeyForm autofocus @saved="open = false" />
      </div>
    </template>
    <template #footer>
      <UButton v-if="me?.ai.own" color="error" variant="ghost" label="Remove key" @click="remove" />
      <UButton color="neutral" variant="outline" :label="asking ? 'Not now' : 'Close'" @click="open = false" />
    </template>
  </UModal>
</template>
