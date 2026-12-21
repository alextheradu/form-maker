<script setup lang="ts">
// Hands a prompt to someone's own AI and takes back what it says.
const props = defineProps<{ prompt: string }>();
const reply = defineModel<string>({ required: true });
const copied = ref(false);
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
    <UFormField label="Send this to your AI" description="Claude, ChatGPT, or an agent in your editor. It explains the job and the format to answer in.">
      <UButton type="button" color="neutral" variant="outline" :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" :label="copied ? 'Copied' : 'Copy prompt'" @click="copy" />
    </UFormField>
    <UFormField label="Paste its reply"><UTextarea v-model="reply" :rows="5" class="font-mono" :ui="{ base: 'text-xs' }" placeholder="The whole message is fine, it doesn't have to be only the code" /></UFormField>
  </div>
</template>
