<script setup lang="ts">
const admin = useFormAdmin();
const days = ref(30);
type Analytics = { views: number; starts: number; submits: number; completionRate: number | null; medianSeconds: number | null; perDay: { day: string; views: number; submits: number }[]; pages: { id: string; title: string; reached: number }[] };
const { data } = await useFetch<Analytics>(`/api/forms/${admin.id}/analytics`, { server: false, query: { days }, key: `analytics-${admin.id}` });
const measure = ref<"submits" | "views">("submits");
const tiles = computed(() => {
  const d = data.value!;
  return [
    { label: "Unique visitors", value: d.views.toLocaleString("en-US") },
    { label: "Started", value: d.starts.toLocaleString("en-US") },
    { label: "Finished", value: d.submits.toLocaleString("en-US") },
    { label: "Completion rate", value: d.completionRate === null ? "–" : `${Math.round(d.completionRate)}%` },
    { label: "Typical time", value: d.medianSeconds === null ? "–" : fmtDuration(d.medianSeconds) },
  ];
});
const funnel = computed(() => {
  const d = data.value!;
  const steps = [...d.pages.map((p) => ({ label: p.title, n: p.reached })), { label: "Finished", n: d.submits }];
  return steps.map((s, i) => ({ ...s, lost: i ? Math.max(0, steps[i - 1]!.n - s.n) : 0 }));
});
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto grid max-w-4xl gap-4 px-6 py-8">
      <USelect v-model="days" class="w-40 justify-self-end" aria-label="Period" :items="[{ label: 'Last 7 days', value: 7 }, { label: 'Last 30 days', value: 30 }, { label: 'Last 90 days', value: 90 }, { label: 'Last year', value: 365 }]" />
      <div v-if="!data" class="grid gap-4"><USkeleton class="h-24" /><USkeleton class="h-64" /></div>
      <template v-else>
        <dl class="grid grid-cols-2 divide-default rounded-lg border border-default bg-default sm:grid-cols-5 sm:divide-x"><div v-for="t in tiles" :key="t.label" class="p-4"><dt class="text-xs text-muted">{{ t.label }}</dt><dd class="mt-1 text-2xl font-semibold text-highlighted">{{ t.value }}</dd></div></dl>
        <section class="rounded-lg border border-default bg-default p-5">
          <header class="mb-6 flex items-center justify-between"><h2 class="text-sm font-medium text-highlighted">By day</h2><UTabs v-model="measure" size="xs" color="neutral" :content="false" :items="[{ label: 'Responses', value: 'submits' }, { label: 'Visitors', value: 'views' }]" /></header>
          <ResultsDaily :days="data.perDay.map((d) => ({ day: d.day, n: d[measure] }))" :noun="measure === 'views' ? 'visitor' : 'response'" />
        </section>
        <section class="rounded-lg border border-default bg-default p-5">
          <h2 class="mb-4 text-sm font-medium text-highlighted">Where people stop</h2>
          <ol class="grid gap-3">
            <li v-for="(s, i) in funnel" :key="i" class="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1 text-sm">
              <span class="truncate">{{ s.label }}</span><span class="tabular-nums text-muted">{{ s.n }}<template v-if="s.lost"> ({{ s.lost }} left)</template></span>
              <span class="col-span-2 h-2 overflow-hidden rounded-r bg-elevated"><i class="block h-full rounded-r bg-primary" :style="{ width: `${Math.min(100, (s.n / Math.max(1, ...funnel.map((x) => x.n))) * 100)}%` }" /></span>
            </li>
          </ol>
        </section>
      </template>
    </div>
  </div>
</template>
