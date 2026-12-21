<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useHead({ title: "My responses" });
type Row = { id: string; slug: string; title: string; status: string; statusLabel: string; submittedAt: string | null; updatedAt: string };
const { data } = await useFetch<Row[]>("/api/my", { server: false });
</script>

<template>
  <div class="mx-auto max-w-5xl px-6 pb-16 md:pt-10">
    <h1 class="text-xl font-semibold text-highlighted">My responses</h1>
    <p class="mt-1 text-sm text-muted">Forms you've filled in while signed in.</p>
    <div v-if="!data" class="mt-6 grid gap-2"><USkeleton v-for="i in 4" :key="i" class="h-12" /></div>
    <UEmpty v-else-if="!data.length" class="mt-6" icon="i-lucide-inbox" title="Nothing here yet" description="Forms you fill in while signed in show up here." />
    <ul v-else class="mt-6 divide-y divide-default border-y border-default">
      <li v-for="r in data" :key="r.id">
        <NuxtLink :to="`/f/${r.slug}`" class="flex items-center gap-4 py-3 hover:bg-elevated/40">
          <span class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">{{ r.title }}</span>
          <span class="text-sm text-muted">{{ timeAgo(r.submittedAt ?? r.updatedAt) }}</span>
          <ResultsStatus :value="r.status" :label="r.statusLabel" />
          <UIcon name="i-lucide-chevron-right" class="size-4 text-dimmed" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
