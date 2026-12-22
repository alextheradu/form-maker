<script setup lang="ts">
// Where someone adds their own AI key.
defineProps<{ autofocus?: boolean }>();
const emit = defineEmits<{ saved: [] }>();
const { meta } = useMeta();
const { load } = useMe();
const key = ref("");
const busy = ref(false);
const error = ref<string | null>(null);
async function save() {
  busy.value = true;
  error.value = null;
  try {
    await api("/api/me/ai-key", { method: "PUT", toast: false, body: { key: key.value } });
    await load(true);
    key.value = "";
    notifySuccess("Key saved");
    emit("saved");
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <!-- Not a <form>: this also sits inside other forms. -->
  <UFormField :label="`Your ${meta?.ai.name ?? 'AI'} key`" :error="error ?? undefined">
    <div class="flex gap-2">
      <UInput v-model="key" type="password" class="flex-1 font-mono" autocomplete="off" :autofocus="autofocus" @keydown.enter.prevent="key.trim() && save()" />
      <UButton type="button" label="Save key" :loading="busy" :disabled="!key.trim()" @click="save" />
    </div>
    <template v-if="!error" #help>
      <a v-if="meta?.ai.keyUrl" :href="meta.ai.keyUrl" target="_blank" rel="noopener" class="text-primary hover:underline">Get a key</a>. It's stored encrypted, and only your own requests use it.
    </template>
  </UFormField>
</template>
