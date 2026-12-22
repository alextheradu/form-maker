<script setup lang="ts">
const admin = useFormAdmin();
const { form, can } = admin;
const route = useRoute();
const ALL = [
  { key: "submissions", label: "Submissions" },
  { key: "ranking", label: "Ranking" },
  { key: "progress", label: "In progress" },
  { key: "summary", label: "Summary" },
  { key: "analytics", label: "Analytics" },
];
const TABS = computed(() => ALL.filter((t) => t.key !== "ranking" || form.value!.settings.reviewable));
const tab = computed(() => TABS.value.find((t) => t.key === route.query.tab)?.key ?? "submissions");
const blind = computed(() => form.value!.settings.reviewable && form.value!.settings.blindReview && can("reviewer"));
</script>

<template>
  <div class="flex h-full flex-col bg-default">
    <nav class="flex h-11 shrink-0 items-stretch gap-1 overflow-x-auto overflow-y-hidden border-b border-default px-4" aria-label="Results">
      <NuxtLink v-for="t in TABS" :key="t.key" :to="{ query: t.key === 'submissions' ? {} : { tab: t.key } }" class="flex shrink-0 items-center whitespace-nowrap border-b-2 px-2.5 text-sm" :class="tab === t.key ? 'border-inverted font-medium text-highlighted' : 'border-transparent text-muted hover:text-default'">{{ t.label }}</NuxtLink>
      <UButton v-if="blind" :to="`/forms/${admin.id}/review`" size="sm" color="neutral" variant="outline" icon="i-lucide-eye-off" label="Blind review" class="ml-auto shrink-0 self-center" />
    </nav>
    <div class="min-h-0 flex-1" :class="(tab === 'summary' || tab === 'analytics') && 'bg-muted'">
      <ResultsSubmissions v-if="tab === 'submissions'" key="sent" kind="sent" />
      <ResultsSubmissions v-else-if="tab === 'progress'" key="partial" kind="partial" />
      <ResultsRanking v-else-if="tab === 'ranking'" />
      <ResultsSummary v-else-if="tab === 'summary'" />
      <ResultsAnalytics v-else />
    </div>
  </div>
</template>
