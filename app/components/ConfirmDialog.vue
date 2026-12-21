<script setup lang="ts">
import type { ConfirmOptions } from "~/composables/useConfirm";

const props = defineProps<ConfirmOptions>();
const emit = defineEmits<{ close: [string | boolean] }>();
const text = ref(props.input?.value ?? "");
const blocked = computed(() => !!props.input && (props.input.match !== undefined ? text.value.trim() !== props.input.match.trim() : !text.value.trim()));
const submit = () => {
  if (!blocked.value) emit("close", props.input ? text.value.trim() : true);
};
</script>

<template>
  <UModal :title="title" :description="body" :close="false" :ui="{ content: 'max-w-md', footer: 'justify-end', description: body ? '' : 'sr-only' }">
    <template v-if="input" #body>
      <form @submit.prevent="submit">
        <UFormField :label="input.label">
          <UInput v-model="text" autofocus :placeholder="input.placeholder" />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <UButton label="Cancel" color="neutral" variant="outline" @click="emit('close', false)" />
      <UButton :label="confirm ?? 'Confirm'" :color="danger ? 'error' : 'primary'" :disabled="blocked" :autofocus="!input" @click="submit" />
    </template>
  </UModal>
</template>
