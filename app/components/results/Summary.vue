<script setup lang="ts">
import type { FieldType } from "#shared/forms/types";
import type { FieldSummary } from "#shared/forms/summary";
import { FIELDS } from "#shared/forms/fields";
import { BLOCKS, DAYS } from "#shared/forms/time";

const admin = useFormAdmin();
type Summary = { total: number; fields: { id: string; label: string; type: FieldType; summary: FieldSummary }[] };
const { data } = await useFetch<Summary>(`/api/forms/${admin.id}/summary`, { server: false, key: `summary-${admin.id}` });
const heat = (n: number, grid: number[][]) => ({ background: n ? `color-mix(in oklab, var(--ui-primary) ${Math.round(10 + (n / Math.max(1, ...grid.flat())) * 55)}%, var(--ui-bg))` : undefined });
const stats = (s: FieldSummary) =>
  s.kind === "scale" || s.kind === "number"
    ? [["Average", s.mean], ["Median", s.median], ...(s.kind === "number" ? [["Lowest", s.min], ["Highest", s.max]] : [["NPS", s.nps ?? null]])].filter((x): x is [string, number] => x[1] !== null)
    : [];
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto max-w-3xl px-6 py-8">
      <div v-if="!data" class="grid gap-4"><USkeleton v-for="i in 4" :key="i" class="h-40" /></div>
      <UEmpty v-else-if="!data.total" icon="i-lucide-chart-column" title="No responses to summarize yet" />
      <div v-else class="grid gap-4">
        <section v-for="f in data.fields" :key="f.id" class="rounded-lg border border-default bg-default p-5">
          <header class="mb-4 flex items-start gap-3">
            <UIcon :name="FIELDS[f.type].icon" class="mt-0.5 size-4 shrink-0 text-muted" />
            <h2 class="flex-1 text-sm font-medium text-highlighted">{{ plain(f.label) }}</h2>
            <span v-if="f.summary.kind !== 'none'" class="text-xs text-muted">{{ plural(f.summary.answered, "answer") }}</span>
          </header>
          <dl v-if="stats(f.summary).length" class="mb-5 flex gap-8"><div v-for="[k, v] in stats(f.summary)" :key="k"><dt class="text-xs text-muted">{{ k }}</dt><dd class="text-xl font-semibold text-highlighted">{{ v }}</dd></div></dl>
          <ResultsBars v-if="'bars' in f.summary" :bars="f.summary.bars" :of="f.summary.answered" :unit="f.summary.kind === 'ranking' ? 'score' : 'count'" />
          <p v-else-if="f.summary.kind === 'consent'" class="text-sm">{{ f.summary.answered }} of {{ f.summary.total }} ticked this</p>
          <p v-else-if="f.summary.kind === 'files'" class="text-sm">{{ f.summary.answered }} of {{ f.summary.total }} uploaded something</p>
          <ul v-else-if="f.summary.kind === 'text'" class="grid gap-2"><li v-for="(t, i) in f.summary.samples" :key="i" class="line-clamp-3 rounded-md bg-elevated/60 px-3 py-2 text-sm">{{ t }}</li></ul>
          <div v-else-if="f.summary.kind === 'matrix' || f.summary.kind === 'availability'" class="overflow-x-auto">
            <table class="w-full border-separate border-spacing-0.5 text-center text-xs">
              <thead><tr><td /><th v-for="c in f.summary.kind === 'matrix' ? f.summary.columns : BLOCKS.map((b) => b.label)" :key="c" class="p-1.5 font-normal text-muted">{{ c }}</th></tr></thead>
              <tbody>
                <tr v-for="(row, i) in f.summary.grid" :key="i"><th class="p-1.5 text-left font-normal">{{ f.summary.kind === "matrix" ? f.summary.rows[i] : DAYS[i]!.label }}</th><td v-for="(n, j) in row" :key="j" class="rounded bg-elevated/50 p-2 tabular-nums text-highlighted" :style="heat(n, f.summary.grid)">{{ n }}</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
