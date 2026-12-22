<script setup lang="ts">
// Hands a prompt to someone's own AI and takes back what it says.
const props = defineProps<{ prompt: string }>();
const reply = defineModel<string>({ required: true });
const copied = ref(false);
const { open: connecting } = useAiApps();
async function copy() {
  await copyText(props.prompt, "Prompt copied");
  copied.value = true;
}
watch(
  () => props.prompt,
  () => (copied.value = false),
);
</script>

<template>
  <div class="grid gap-4">
    <div class="flex items-center gap-3 rounded-md bg-muted px-3 py-2.5">
      <p class="min-w-0 flex-1 text-sm"><span class="font-medium">Skip the copying.</span> <span class="text-muted">Connect Claude or ChatGPT once and it works on your forms directly.</span></p>
      <UButton type="button" size="sm" color="neutral" variant="outline" label="Connect" @click="connecting = true" />
    </div>
    <UFormField label="Or send this to your AI" description="Claude, ChatGPT, or an agent in your editor. It explains the job and the format to answer in.">
      <UButton type="button" color="neutral" variant="outline" :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" :label="copied ? 'Copied' : 'Copy prompt'" @click="copy" />
    </UFormField>
    <UFormField label="Paste its reply"><UTextarea v-model="reply" :rows="5" class="font-mono" :ui="{ base: 'text-xs' }" placeholder="The whole message is fine, it doesn't have to be only the code" /></UFormField>
  </div>
</template>
