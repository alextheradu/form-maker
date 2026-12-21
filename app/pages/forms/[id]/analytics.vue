<script setup lang="ts">
type Analytics = {
  days: number;
  views: number;
  starts: number;
  submits: number;
  partials: number;
  startRate: number | null;
  completionRate: number | null;
  medianSeconds: number | null;
  perDay: { day: string; views: number; submits: number }[];
  pages: { id: string; title: string; reached: number }[];
};

const { id, form } = useFormAdmin();
useHead({ title: () => `Analytics · ${form.value?.title ?? ""}` });
const days = ref(30);
const data = ref<Analytics | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);
async function load() {
  loading.value = true;
  error.value = null;
  try {
    data.value = await api<Analytics>(`/api/forms/${id}/analytics?days=${days.value}`, { toast: false });
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(days, load);

const duration = (s: number | null) => (s === null ? "–" : s < 90 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const pctText = (n: number | null) => (n === null ? "–" : `${n}%`);

// ---------- line chart ----------
const W = 720;
const H = 200;
const PAD = { l: 34, r: 12, t: 12, b: 26 };
const hover = ref<number | null>(null);
const chart = computed(() => {
  const pts = data.value?.perDay ?? [];
  const max = Math.max(1, ...pts.map((p) => Math.max(p.views, p.submits)));
  const niceMax = max <= 5 ? max : Math.ceil(max / 5) * 5;
  const x = (i: number) => PAD.l + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v / niceMax) * (H - PAD.t - PAD.b);
  const line = (key: "views" | "submits") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const area = `${line("views")} L${x(pts.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ticks = [0, niceMax / 2, niceMax].map((v) => ({ v: Math.round(v), y: y(v) }));
  const every = Math.max(1, Math.ceil(pts.length / 7));
  const labels = pts.flatMap((p, i) => (i % every === 0 || i === pts.length - 1 ? [{ x: x(i), text: new Date(`${p.day}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) }] : []));
  return { pts, x, y, views: line("views"), submits: line("submits"), area, ticks, labels };
});
function onMove(e: MouseEvent) {
  const svg = e.currentTarget as SVGElement;
  const r = svg.getBoundingClientRect();
  const px = ((e.clientX - r.left) / r.width) * W;
  const n = chart.value.pts.length;
  if (n < 1) return;
  hover.value = Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1))));
}

// ---------- funnel ----------
const funnel = computed(() => {
  const pages = data.value?.pages ?? [];
  const top = Math.max(1, data.value?.starts ?? 0, data.value?.submits ?? 0, ...pages.map((p) => p.reached));
  const steps = [...pages.map((p) => ({ label: p.title, n: p.reached })), { label: "Submitted", n: data.value?.submits ?? 0 }];
  return steps.map((s, i) => ({ ...s, pct: Math.round((s.n / top) * 100), drop: i > 0 && steps[i - 1]!.n ? Math.max(0, Math.round(((steps[i - 1]!.n - s.n) / steps[i - 1]!.n) * 100)) : null }));
});
</script>

<template>
  <div class="page analytics">
    <div class="row row-between row-wrap">
      <div>
        <h2>Analytics</h2>
        <p class="small muted">Counted per visitor, anonymously. Previews by your team aren't counted.</p>
      </div>
      <UiSeg v-model="days" :options="[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }]" />
    </div>

    <div v-if="error" class="empty">
      <h3>Couldn't load analytics</h3>
      <p>{{ error }}</p>
      <button class="btn btn-sm" style="margin-top: 10px" @click="load">Try again</button>
    </div>
    <div v-else-if="!data" class="kpis">
      <div v-for="i in 6" :key="i" class="skeleton" style="height: 82px" />
    </div>
    <template v-else>
      <div class="kpis" :class="{ dim: loading }">
        <div class="kpi"><span class="kpi-label">Views</span><span class="kpi-value">{{ data.views }}</span><span class="kpi-sub">people who opened it</span></div>
        <div class="kpi"><span class="kpi-label">Starts</span><span class="kpi-value">{{ data.starts }}</span><span class="kpi-sub">{{ pctText(data.startRate) }} of viewers answered something</span></div>
        <div class="kpi"><span class="kpi-label">Submissions</span><span class="kpi-value">{{ data.submits }}</span><span class="kpi-sub">in the last {{ data.days }} days</span></div>
        <div class="kpi"><span class="kpi-label">Completion rate</span><span class="kpi-value">{{ pctText(data.completionRate) }}</span><span class="kpi-sub">of people who started</span></div>
        <div class="kpi"><span class="kpi-label">Time to complete</span><span class="kpi-value">{{ duration(data.medianSeconds) }}</span><span class="kpi-sub">median</span></div>
        <div class="kpi"><span class="kpi-label">Partial responses</span><span class="kpi-value">{{ data.partials }}</span><span class="kpi-sub">started, not sent yet</span></div>
      </div>

      <div class="card card-pad">
        <div class="row row-between row-wrap" style="margin-bottom: 8px">
          <h3>Views and submissions</h3>
          <div class="legend small">
            <span><i class="lg-views" /> Views</span>
            <span><i class="lg-submits" /> Submissions</span>
          </div>
        </div>
        <div class="linechart">
          <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`Views and submissions per day over the last ${data.days} days`" @mousemove="onMove" @mouseleave="hover = null">
            <g class="grid">
              <g v-for="t in chart.ticks" :key="t.v">
                <line :x1="PAD.l" :x2="W - PAD.r" :y1="t.y" :y2="t.y" />
                <text :x="PAD.l - 6" :y="t.y + 3" text-anchor="end">{{ t.v }}</text>
              </g>
              <text v-for="(l, i) in chart.labels" :key="i" :x="l.x" :y="H - 6" text-anchor="middle">{{ l.text }}</text>
            </g>
            <path :d="chart.area" class="area" />
            <path :d="chart.views" class="line views" />
            <path :d="chart.submits" class="line submits" />
            <g v-if="hover !== null && chart.pts[hover]">
              <line :x1="chart.x(hover)" :x2="chart.x(hover)" :y1="PAD.t" :y2="H - PAD.b" class="cursor" />
              <circle :cx="chart.x(hover)" :cy="chart.y(chart.pts[hover]!.views)" r="3.5" class="dot-views" />
              <circle :cx="chart.x(hover)" :cy="chart.y(chart.pts[hover]!.submits)" r="3.5" class="dot-submits" />
            </g>
          </svg>
          <div v-if="hover !== null && chart.pts[hover]" class="tip" :style="{ left: `${(chart.x(hover) / W) * 100}%` }">
            <strong>{{ fmtDate(`${chart.pts[hover]!.day}T00:00:00`) }}</strong>
            <span>{{ chart.pts[hover]!.views }} views · {{ chart.pts[hover]!.submits }} submissions</span>
          </div>
        </div>
      </div>

      <div class="card card-pad">
        <h3 style="margin-bottom: 4px">Where people drop off</h3>
        <p class="small muted" style="margin-bottom: 12px">How many people reached each page, as a share of everyone who started.</p>
        <div v-if="!data.starts && !data.submits" class="small muted">Nobody has started the form in this period.</div>
        <div v-else class="funnel">
          <div v-for="(s, i) in funnel" :key="i" class="funnel-step">
            <span class="funnel-label ellipsis" :title="s.label">{{ s.label }}</span>
            <span class="funnel-track"><span class="funnel-fill" :class="{ last: i === funnel.length - 1 }" :style="{ width: `${s.pct}%` }" /></span>
            <span class="funnel-num"><strong>{{ s.n }}</strong><span class="muted" style="margin-left: 4px">{{ s.pct }}%</span></span>
            <span class="funnel-drop small">{{ s.drop ? `−${s.drop}%` : "" }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style>
.analytics {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1000px;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.kpis.dim {
  opacity: 0.6;
}
.kpi {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kpi-label {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 550;
}
.kpi-value {
  font-size: 26px;
  font-weight: 750;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.kpi-sub {
  font-size: 11px;
  color: var(--muted);
}
.legend {
  display: flex;
  gap: 14px;
  color: var(--text-2);
}
.legend i {
  display: inline-block;
  width: 14px;
  height: 3px;
  border-radius: 2px;
  vertical-align: middle;
  margin-right: 4px;
}
.lg-views {
  background: var(--blue);
}
.lg-submits {
  background: var(--accent);
}
.linechart {
  position: relative;
}
.linechart svg {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}
.linechart .grid line {
  stroke: var(--border);
  stroke-width: 1;
}
.linechart .grid text {
  font-size: 10px;
  fill: var(--muted);
}
.linechart .area {
  fill: color-mix(in srgb, var(--blue) 10%, transparent);
}
.linechart .line {
  fill: none;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.linechart .line.views {
  stroke: var(--blue);
}
.linechart .line.submits {
  stroke: var(--accent);
}
.linechart .cursor {
  stroke: var(--border-strong);
  stroke-dasharray: 3 3;
}
.dot-views {
  fill: var(--blue);
}
.dot-submits {
  fill: var(--accent);
}
.tip {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  background: var(--text);
  color: #fff;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  pointer-events: none;
  white-space: nowrap;
}
.funnel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.funnel-step {
  display: grid;
  grid-template-columns: minmax(100px, 200px) 1fr 80px 50px;
  gap: 10px;
  align-items: center;
  font-size: 13px;
}
.funnel-track {
  height: 22px;
  background: var(--surface-2);
  border-radius: 5px;
  overflow: hidden;
}
.funnel-fill {
  display: block;
  height: 100%;
  background: var(--blue);
  border-radius: 5px;
  min-width: 2px;
  transition: width 0.4s;
}
.funnel-fill.last {
  background: var(--accent);
}
.funnel-num {
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.funnel-drop {
  color: var(--danger);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 640px) {
  .funnel-step {
    grid-template-columns: 90px 1fr 64px;
  }
  .funnel-drop {
    display: none;
  }
}
</style>
