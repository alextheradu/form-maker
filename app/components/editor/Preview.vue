<script setup lang="ts">
const open = defineModel<boolean>("open", { default: false });
const { previewUrl } = useFormAdmin();
const device = ref("desktop");
const run = ref(0);
watch(open, (v) => v && run.value++);
</script>

<template>
  <UModal v-model:open="open" fullscreen :close="false" title="Preview" description="Try the form. Responses aren't saved." :ui="{ header: 'hidden', body: 'p-0 sm:p-0 flex flex-col bg-muted' }">
    <template #body>
      <div class="grid h-(--app-topbar) shrink-0 grid-cols-3 items-center border-b border-default bg-default px-3">
        <p class="pl-1 text-sm font-medium">Preview</p>
        <UTabs v-model="device" class="justify-self-center" size="xs" color="neutral" :content="false" :items="[{ icon: 'i-lucide-monitor', value: 'desktop', label: 'Desktop' }, { icon: 'i-lucide-smartphone', value: 'mobile', label: 'Mobile' }]" />
        <div class="flex justify-end gap-1.5">
          <UButton color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" label="Restart" @click="run++" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-external-link" aria-label="Open in a new tab" :to="previewUrl" target="_blank" />
          <UButton color="neutral" variant="outline" icon="i-lucide-x" label="Close" @click="open = false" />
        </div>
      </div>
      <div class="flex min-h-0 flex-1 justify-center" :class="device === 'mobile' && 'p-6'">
        <iframe :key="run" :src="previewUrl" title="Form preview" class="h-full bg-white" :class="device === 'mobile' ? 'w-[390px] rounded-2xl border border-default shadow-sm' : 'w-full'" />
      </div>
    </template>
  </UModal>
</template>
