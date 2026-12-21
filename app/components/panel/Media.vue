<script setup lang="ts">
// An uploaded file or a link to one.
const props = withDefaults(defineProps<{ label?: string; accept?: string; kind?: "image" | "pdf" | "video" }>(), { accept: "image/png,image/jpeg,image/gif,image/webp", kind: "image" });
const model = defineModel<string | undefined>();
const picker = useTemplateRef("picker");
const busy = ref(false);
async function upload(file: File | undefined) {
  if (!file) return;
  busy.value = true;
  try {
    model.value = await uploadAsset(file);
  } catch {
    // api() already showed why.
  } finally {
    busy.value = false;
    if (picker.value) picker.value.value = "";
  }
}
function setLink(link: string) {
  if (!link || /^(https?:\/\/|\/files\/)/.test(link)) model.value = link || undefined;
  else notifyError("Use a link that starts with https://");
}
</script>

<template>
  <UFormField :label="label">
    <div class="grid gap-2">
      <div v-if="model && kind === 'image'" class="relative overflow-hidden rounded-md border border-default bg-elevated">
        <img :src="model" alt="" class="h-28 w-full object-contain" />
      </div>
      <div class="flex gap-2">
        <UInput :model-value="model ?? ''" size="sm" placeholder="Paste a link" class="flex-1" :aria-label="`${label ?? kind} link`" @change="setLink(($event.target as HTMLInputElement).value.trim())" />
        <UButton v-if="kind !== 'video'" size="sm" color="neutral" variant="outline" icon="i-lucide-upload" label="Upload" :loading="busy" @click="picker?.click()" />
        <UButton v-if="model" size="sm" color="neutral" variant="ghost" icon="i-lucide-trash-2" aria-label="Remove" @click="model = undefined" />
      </div>
      <input ref="picker" type="file" hidden :accept="props.accept" @change="upload(($event.target as HTMLInputElement).files?.[0])" />
    </div>
  </UFormField>
</template>
