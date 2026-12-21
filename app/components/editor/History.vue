<script setup lang="ts">
const open = defineModel<boolean>("open", { default: false });
const admin = useFormAdmin();
const { data, form } = admin;
const { ask } = useConfirm();
const versions = computed(() => data.value?.versions ?? []);
async function restore(v: { id: string; version: number }) {
  if (!(await ask({ title: `Restore version ${v.version}?`, body: "It replaces your current draft. The live form doesn't change until you publish.", confirm: "Restore" }))) return;
  await admin.restoreVersion(v.id);
  open.value = false;
  notifySuccess(`Version ${v.version} is now your draft`);
}
</script>

<template>
  <USlideover v-model:open="open" title="Version history" description="A version is saved every time you publish.">
    <template #body>
      <ol v-if="versions.length" class="grid divide-y divide-default">
        <li v-for="v in versions" :key="v.id" class="flex items-center gap-3 py-3 first:pt-0">
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium text-highlighted">Version {{ v.version }} <UBadge v-if="v.id === form?.publishedVersionId" size="sm" color="success" variant="subtle" label="Live" class="ml-1" /></p>
            <p class="truncate text-xs text-muted">{{ fmtDateTime(v.publishedAt) }}, {{ v.title }}</p>
          </div>
          <UButton size="sm" color="neutral" variant="outline" label="Restore" @click="restore(v)" />
        </li>
      </ol>
      <UEmpty v-else icon="i-lucide-history" title="No versions yet" description="Publish the form to save the first one." />
    </template>
  </USlideover>
</template>
