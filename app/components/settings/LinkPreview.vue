<script setup lang="ts">
const { form, data } = useFormAdmin();
const seo = computed(() => form.value!.settings.seo);
const image = computed({ get: () => seo.value.image || undefined, set: (v) => (seo.value.image = v ?? "") });
const host = computed(() => new URL(data.value!.url).host);
</script>

<template>
  <SettingsGroup title="Link preview" description="How the link looks when it's shared in Slack, Discord or messages.">
    <UFormField label="Title"><UInput v-model="seo.title" :placeholder="form!.title" /></UFormField>
    <UFormField label="Description"><UTextarea v-model="seo.description" autoresize :rows="2" :placeholder="form!.description ?? ''" /></UFormField>
    <PanelMedia v-model="image" label="Image" />
    <div class="max-w-sm overflow-hidden rounded-md border border-default">
      <img v-if="image" :src="image" alt="" class="aspect-[1.91] w-full object-cover" />
      <div class="grid gap-0.5 bg-elevated/50 px-3 py-2.5 text-sm">
        <span class="text-xs text-muted">{{ host }}</span>
        <span class="truncate font-medium text-highlighted">{{ seo.title || form!.title }}</span>
        <span class="line-clamp-2 text-xs text-muted">{{ seo.description || form!.description }}</span>
      </div>
    </div>
    <PanelToggle v-model="seo.noindex" label="Hide from search engines" />
  </SettingsGroup>
</template>
