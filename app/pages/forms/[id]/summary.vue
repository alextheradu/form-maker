<script setup lang="ts">
import type { FieldSummary } from "#shared/forms/summary";
import type { FieldType } from "#shared/forms/types";
import { BLOCKS, DAYS } from "#shared/forms/time";
import { renderMarkdown } from "#shared/forms/markdown";

type SummaryRes = { total: number; perDay: { label: string; n: number }[]; fields: { id: string; label: string; type: FieldType; summary: FieldSummary }[] };

const { id, form } = useFormAdmin();
useHead({ title: () => `Summary · ${form.value?.title ?? ""}` });
const data = ref<SummaryRes | null>(null);
const error = ref<string | null>(null);
async function load() {
  error.value = null;
  try {
    data.value = await api<SummaryRes>(`/api/forms/${id}/summary`, { toast: false });
  } catch (e) {
    error.value = (e as Error).message;
  }
}
onMounted(load);

const last30 = computed(() => data.value?.perDay.reduce((a, b) => a + b.n, 0) ?? 0);
const label = (l: string) => renderMarkdown(l).replace(/^<p>|<\/p>$/g, "");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? "–" : Number.isInteger(n) ? String(n) : n.toFixed(2));
function heat(n: number, max: number) {
  if (!n || !max) return "var(--surface-2)";
  return `color-mix(in srgb, var(--accent) ${Math.round(15 + (n / max) * 85)}%, white)`;
}
const gridMax = (grid: number[][]) => Math.max(0, ...grid.flat());
const npsTone = (n: number) => (n >= 30 ? "tone-green" : n >= 0 ? "tone-yellow" : "tone-red");
</script>

<template>
  <div class="page summary">
    <div v-if="error" class="empty">
      <h3>Couldn't load the summary</h3>
      <p>{{ error }}</p>
      <button class="btn btn-sm" style="margin-top: 10px" @click="load">Try again</button>
    </div>
    <div v-else-if="!data" class="stack">
      <div class="skeleton" style="height: 200px" />
      <div class="skeleton" style="height: 160px" />
    </div>
    <template v-else>
      <div class="card card-pad">
        <div class="row row-between row-wrap" style="margin-bottom: 12px">
          <div>
            <div class="section-title">Responses</div>
            <div class="sum-big">{{ data.total }}</div>
          </div>
          <span class="small muted">{{ last30 }} in the last 30 days · withdrawn and unsent ones not counted</span>
        </div>
        <InboxColumns :bars="data.perDay" :height="120" date-labels />
      </div>

      <div v-if="!data.total" class="empty">
        <h3>No responses yet</h3>
        <p>Charts for each question show up here once people answer.</p>
      </div>

      <template v-else>
        <article v-for="(f, i) in data.fields" :key="f.id" class="card card-pad sum-card">
          <header class="sum-head">
            <span class="sum-n">{{ i + 1 }}</span>
            <!-- renderMarkdown escapes everything first -->
            <h3 class="grow" v-html="label(f.label)" />
            <span v-if="f.summary.kind !== 'none'" class="small muted nowrap">{{ f.summary.answered }} of {{ f.summary.total }} answered</span>
          </header>

          <template v-if="f.summary.kind === 'choice'">
            <InboxBars :bars="f.summary.bars" :total="f.summary.multi ? f.summary.answered : undefined" />
            <p v-if="f.summary.multi && f.type === 'multi_choice'" class="tiny muted" style="margin-top: 6px">People could pick more than one, so shares add up to more than 100%.</p>
          </template>

          <template v-else-if="f.summary.kind === 'scale'">
            <div class="sum-stats">
              <span><span class="muted small">Average</span><strong>{{ fmtNum(f.summary.mean) }}</strong></span>
              <span><span class="muted small">Median</span><strong>{{ fmtNum(f.summary.median) }}</strong></span>
              <span v-if="f.summary.nps !== null && f.summary.nps !== undefined">
                <span class="muted small">NPS</span><strong><span class="badge" :class="npsTone(f.summary.nps)" style="font-size: 14px; height: 24px">{{ f.summary.nps > 0 ? "+" : "" }}{{ f.summary.nps }}</span></strong>
              </span>
            </div>
            <InboxColumns :bars="f.summary.bars" :height="100" />
            <div v-if="f.summary.minLabel || f.summary.maxLabel" class="row row-between tiny muted">
              <span>{{ f.summary.minLabel }}</span><span>{{ f.summary.maxLabel }}</span>
            </div>
          </template>

          <template v-else-if="f.summary.kind === 'number'">
            <div class="sum-stats">
              <span><span class="muted small">Average</span><strong>{{ fmtNum(f.summary.mean) }}</strong></span>
              <span><span class="muted small">Median</span><strong>{{ fmtNum(f.summary.median) }}</strong></span>
              <span><span class="muted small">Lowest</span><strong>{{ fmtNum(f.summary.min) }}</strong></span>
              <span><span class="muted small">Highest</span><strong>{{ fmtNum(f.summary.max) }}</strong></span>
            </div>
            <InboxColumns v-if="f.summary.bars.length" :bars="f.summary.bars" :height="100" />
          </template>

          <template v-else-if="f.summary.kind === 'text'">
            <ul v-if="f.summary.samples.length" class="sum-samples">
              <li v-for="(s, j) in f.summary.samples" :key="j">{{ s.length > 400 ? `${s.slice(0, 400)}…` : s }}</li>
            </ul>
            <div class="row row-between small muted" style="margin-top: 8px">
              <span>Average length {{ f.summary.avgLength }} characters</span>
              <NuxtLink :to="`/forms/${id}/responses?view=table`">See all in Table →</NuxtLink>
            </div>
          </template>

          <template v-else-if="f.summary.kind === 'ranking'">
            <p class="tiny muted" style="margin-bottom: 6px">Average ranking points (higher is ranked nearer the top).</p>
            <InboxBars :bars="f.summary.bars" :percent="false" :format="(n: number) => n.toFixed(2)" />
          </template>

          <template v-else-if="f.summary.kind === 'matrix'">
            <div style="overflow-x: auto">
              <table class="sum-matrix">
                <thead>
                  <tr>
                    <th />
                    <th v-for="c in f.summary.columns" :key="c">{{ c }}</th>
                  </tr>
                </thead>
                <tbody>
                <tr v-for="(row, ri) in f.summary.rows" :key="ri">
                  <th>{{ row }}</th>
                  <td v-for="(n, ci) in f.summary.grid[ri]" :key="ci" :style="{ background: heat(n, gridMax(f.summary.grid)), color: n / Math.max(1, gridMax(f.summary.grid)) > 0.6 ? '#fff' : undefined }">{{ n }}</td>
                </tr>
                </tbody>
              </table>
            </div>
          </template>

          <template v-else-if="f.summary.kind === 'availability'">
            <div style="overflow-x: auto">
              <table class="sum-matrix">
                <thead>
                  <tr>
                    <th />
                    <th v-for="d in DAYS" :key="d.key">{{ d.label }}</th>
                  </tr>
                </thead>
                <tbody>
                <tr v-for="(b, bi) in BLOCKS" :key="b.key">
                  <th :title="b.hours">{{ b.label }} <span class="tiny muted">{{ b.hours }}</span></th>
                  <td v-for="(d, di) in DAYS" :key="d.key" :title="`${d.label} ${b.label}: ${f.summary.grid[di]?.[bi] ?? 0}`" :style="{ background: heat(f.summary.grid[di]?.[bi] ?? 0, gridMax(f.summary.grid)), color: (f.summary.grid[di]?.[bi] ?? 0) / Math.max(1, gridMax(f.summary.grid)) > 0.6 ? '#fff' : undefined }">
                    {{ f.summary.grid[di]?.[bi] ?? 0 }}
                  </td>
                </tr>
                </tbody>
              </table>
            </div>
          </template>

          <template v-else-if="f.summary.kind === 'timezone'">
            <InboxBars :bars="f.summary.bars" />
          </template>

          <template v-else-if="f.summary.kind === 'files' || f.summary.kind === 'consent'">
            <div class="sum-stats">
              <span>
                <span class="muted small">{{ f.summary.kind === "files" ? "Uploaded" : "Agreed" }}</span>
                <strong>{{ f.summary.answered }}</strong>
              </span>
              <span><span class="muted small">Share</span><strong>{{ pct(f.summary.answered, f.summary.total) }}%</strong></span>
            </div>
          </template>
        </article>
      </template>
    </template>
  </div>
</template>

<style>
.summary {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 900px;
}
.sum-big {
  font-size: 34px;
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.1;
}
.sum-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sum-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.sum-head h3 p {
  margin: 0;
}
.sum-n {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  background: var(--surface-2);
  border-radius: 6px;
  padding: 1px 7px;
}
.sum-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.sum-stats > span {
  display: flex;
  flex-direction: column;
}
.sum-stats strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.sum-samples {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sum-samples li {
  background: var(--surface-2);
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.sum-matrix {
  border-collapse: separate;
  border-spacing: 3px;
  font-size: 12px;
}
.sum-matrix th {
  font-weight: 550;
  color: var(--text-2);
  text-align: left;
  padding: 2px 8px 2px 0;
  white-space: nowrap;
}
.sum-matrix td {
  min-width: 44px;
  height: 30px;
  text-align: center;
  border-radius: 5px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
