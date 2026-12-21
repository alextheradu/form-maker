<script setup lang="ts">
// The inbox (modeled on cont.d's): list on the left, the selected response on the right.
// j/k or ↓/↑ move, a/n/r decide, s stars, / searches, Escape closes.
import type { ResponseStatus } from "#shared/forms/types";
import { maxQuizScore } from "#shared/forms/logic";

type Row = {
  id: string;
  status: ResponseStatus;
  name: string | null;
  email: string | null;
  slackId: string | null;
  submittedAt: string | null;
  updatedAt: string;
  preview: string;
  score: number | null;
  reviewScore: number | null;
  reviewers: number;
  myScore: number | null;
  starred: boolean;
  assignee: { id: string; name: string | null } | null;
  own: boolean;
};
type ListRes = { total: number; page: number; limit: number; counts: Record<string, number>; rows: Row[] };
type RowPatch = { status?: ResponseStatus; starred?: boolean; reviewScore?: number | null; myScore?: number | null; reviewers?: number };
type TableRes = { columns: { id: string; label: string; type: string; ref: string | null }[]; rows: { id: string; name: string; email: string; status: string; statusKey: ResponseStatus; submittedAt: string | null; score: number | null; reviewScore: number | null; cells: string[] }[] };

const { id, form, can } = useFormAdmin();
useHead({ title: () => `Responses · ${form.value?.title ?? ""}` });
const route = useRoute();
const router = useRouter();
const reviewable = computed(() => !!form.value?.settings.reviewable);
const isQuiz = computed(() => (form.value ? maxQuizScore(form.value.definition) > 0 : false));

const status = ref(String(route.query.status ?? "all"));
const q = ref(String(route.query.q ?? ""));
const sort = ref(String(route.query.sort ?? "newest"));
const starred = ref(route.query.starred === "1");
const mineOnly = ref(route.query.mine === "1");
const view = ref<"list" | "table">(route.query.view === "table" ? "table" : "list");
const rows = ref<Row[]>([]);
const total = ref(0);
const counts = ref<Record<string, number>>({});
const page = ref(0);
const loading = ref(true);
const loadingMore = ref(false);
const listError = ref<string | null>(null);
const selectedId = ref<string | null>(typeof route.query.r === "string" ? route.query.r : null);
const detail = ref<{ decide: (d: "accepted" | "needs_info" | "rejected") => void; decisionOpen: () => boolean; closeDecision: () => void; toggleStar: () => void } | null>(null);
const searchBox = ref<HTMLInputElement | null>(null);
const listEl = ref<HTMLElement | null>(null);

const FILTERS = computed(() => {
  const c = counts.value;
  const all = Object.entries(c).reduce((a, [k, n]) => (k === "draft" ? a : a + n), 0);
  const list: { value: string; label: string; n: number }[] = [{ value: "all", label: "All", n: all }];
  if (reviewable.value) {
    list.push(
      { value: "submitted", label: "New", n: c.submitted ?? 0 },
      { value: "in_review", label: "In review", n: c.in_review ?? 0 },
      { value: "needs_info", label: "Needs info", n: c.needs_info ?? 0 },
      { value: "accepted", label: "Accepted", n: c.accepted ?? 0 },
      { value: "rejected", label: "Rejected", n: c.rejected ?? 0 },
    );
  }
  if (c.withdrawn || status.value === "withdrawn") list.push({ value: "withdrawn", label: "Withdrawn", n: c.withdrawn ?? 0 });
  list.push({ value: "draft", label: "Partial", n: c.draft ?? 0 });
  return list;
});

function query(p = 0) {
  const params = new URLSearchParams({ status: status.value, sort: sort.value, page: String(p), limit: "50" });
  if (q.value.trim()) params.set("q", q.value.trim());
  if (starred.value) params.set("starred", "1");
  if (mineOnly.value) params.set("mine", "1");
  return params.toString();
}

async function load() {
  loading.value = true;
  listError.value = null;
  try {
    const res = await api<ListRes>(`/api/forms/${id}/responses?${query(0)}`, { toast: false });
    rows.value = res.rows;
    total.value = res.total;
    counts.value = res.counts;
    page.value = 0;
    // Open the first one on wide screens so there's always something to read.
    if (!selectedId.value && res.rows.length && import.meta.client && window.innerWidth > 900 && view.value === "list") select(res.rows[0]!.id, true);
  } catch (e) {
    listError.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
async function loadMore() {
  loadingMore.value = true;
  try {
    const res = await api<ListRes>(`/api/forms/${id}/responses?${query(page.value + 1)}`);
    rows.value.push(...res.rows.filter((r) => !rows.value.some((x) => x.id === r.id)));
    page.value = res.page;
    total.value = res.total;
  } finally {
    loadingMore.value = false;
  }
}

const reload = debounce(load, 250);
watch([status, sort, starred, mineOnly], () => load());
watch(q, () => reload());
watch([status, q, sort, starred, mineOnly, view, selectedId], () => {
  const query: Record<string, string> = {};
  if (status.value !== "all") query.status = status.value;
  if (q.value.trim()) query.q = q.value.trim();
  if (sort.value !== "newest") query.sort = sort.value;
  if (starred.value) query.starred = "1";
  if (mineOnly.value) query.mine = "1";
  if (view.value === "table") query.view = "table";
  if (selectedId.value) query.r = selectedId.value;
  router.replace({ query });
});
watch(
  () => route.query.r,
  (r) => {
    if (typeof r === "string" && r !== selectedId.value) selectedId.value = r;
  },
);

function select(rid: string, quiet = false) {
  selectedId.value = rid;
  view.value = "list";
  if (!quiet)
    nextTick(() => {
      listEl.value?.querySelector(`[data-id="${rid}"]`)?.scrollIntoView({ block: "nearest" });
    });
}

function patchRow(patch: RowPatch) {
  const row = rows.value.find((r) => r.id === selectedId.value);
  if (!row) return;
  if (patch.status && patch.status !== row.status) {
    counts.value = { ...counts.value, [row.status]: Math.max(0, (counts.value[row.status] ?? 1) - 1), [patch.status]: (counts.value[patch.status] ?? 0) + 1 };
  }
  Object.assign(row, patch);
}
function removeSelected() {
  const i = rows.value.findIndex((r) => r.id === selectedId.value);
  const row = rows.value[i];
  if (row) counts.value = { ...counts.value, [row.status]: Math.max(0, (counts.value[row.status] ?? 1) - 1) };
  rows.value.splice(i, 1);
  total.value = Math.max(0, total.value - 1);
  selectedId.value = rows.value[Math.min(i, rows.value.length - 1)]?.id ?? null;
}

function move(delta: number) {
  if (!rows.value.length) return;
  const i = rows.value.findIndex((r) => r.id === selectedId.value);
  const next = rows.value[Math.max(0, Math.min(rows.value.length - 1, (i === -1 ? -1 : i) + delta))];
  if (next) select(next.id);
  if (i + delta >= rows.value.length - 3 && rows.value.length < total.value && !loadingMore.value) loadMore();
}

/** Typing in a field shouldn't move the selection (cont.d's rule). */
const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.querySelector(".modal-backdrop")) return;
  if (typing(e.target)) {
    if (e.key === "Escape") (e.target as HTMLElement).blur();
    return;
  }
  if (view.value !== "list") return;
  const k = e.key;
  if (k === "j" || k === "ArrowDown") move(1);
  else if (k === "k" || k === "ArrowUp") move(-1);
  else if (k === "/") searchBox.value?.focus();
  else if (k === "s" && selectedId.value) detail.value?.toggleStar();
  else if ((k === "a" || k === "n" || k === "r") && selectedId.value && reviewable.value && can("reviewer")) detail.value?.decide(k === "a" ? "accepted" : k === "n" ? "needs_info" : "rejected");
  else if (k === "Escape") {
    if (detail.value?.decisionOpen()) detail.value.closeDecision();
    else selectedId.value = null;
  } else return;
  e.preventDefault();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

// ---------- table view ----------
const table = ref<TableRes | null>(null);
const tableLoading = ref(false);
async function loadTable() {
  tableLoading.value = true;
  try {
    table.value = await api<TableRes>(`/api/forms/${id}/table`);
  } finally {
    tableLoading.value = false;
  }
}
watch(view, (v) => v === "table" && !table.value && loadTable());

// Client-side only: the session cookie lives in the browser.
onMounted(() => {
  load();
  if (view.value === "table") loadTable();
});

const label = (r: Row) => r.name || r.email || "Anonymous";
const exportBase = computed(() => `/api/forms/${id}/export`);
</script>

<template>
  <div class="inbox" :class="{ 'has-selection': !!selectedId && view === 'list' }">
    <div class="inbox-bar">
      <div class="inbox-filters" role="tablist" aria-label="Filter by status">
        <button v-for="f in FILTERS" :key="f.value" class="chip" role="tab" :aria-selected="status === f.value" @click="status = f.value">
          {{ f.label }} <span class="chip-n">{{ f.n }}</span>
        </button>
      </div>
      <div class="row row-wrap inbox-tools">
        <input ref="searchBox" v-model="q" class="input input-sm" type="search" placeholder="Search names, emails, answers  ( / )" aria-label="Search responses" style="width: 240px" />
        <select v-model="sort" class="select select-sm" aria-label="Sort" style="width: 150px">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="updated">Recently changed</option>
          <option v-if="reviewable" value="review">Review score</option>
          <option v-if="isQuiz" value="score">Quiz score</option>
        </select>
        <button class="btn btn-sm" :aria-pressed="starred" :class="{ on: starred }" title="Only starred" @click="starred = !starred">★ Starred</button>
        <button v-if="reviewable" class="btn btn-sm" :class="{ on: mineOnly }" :aria-pressed="mineOnly" @click="mineOnly = !mineOnly">Assigned to me</button>
        <div class="grow" />
        <UiSeg v-model="view" :options="[{ value: 'list', label: 'List' }, { value: 'table', label: 'Table' }]" />
        <NuxtLink v-if="reviewable && can('reviewer')" :to="`/forms/${id}/review`" class="btn btn-sm" title="Score responses one at a time, picked at random, without names">Blind review</NuxtLink>
        <UiMenu label="Export">
          <template #trigger="{ toggle }">
            <button class="btn btn-sm" @click.stop="toggle">Export ▾</button>
          </template>
          <a :href="exportBase">CSV, everything</a>
          <a v-if="reviewable" :href="`${exportBase}?status=accepted`">CSV, only accepted</a>
          <a :href="`${exportBase}?format=json`">JSON, everything</a>
        </UiMenu>
      </div>
    </div>

    <div v-if="view === 'table'" class="inbox-table-wrap">
      <div v-if="tableLoading && !table" class="empty"><span class="spinner" /></div>
      <div v-else-if="table && !table.rows.length" class="empty">
        <h3>No responses yet</h3>
        <p>Share the form to start collecting them.</p>
      </div>
      <div v-else-if="table" class="inbox-table">
        <table class="table">
          <thead>
            <tr>
              <th class="sticky-col">Name</th>
              <th>Status</th>
              <th>Sent</th>
              <th v-if="reviewable">Review</th>
              <th v-for="c in table.columns" :key="c.id" :title="c.label">{{ c.label.length > 40 ? `${c.label.slice(0, 40)}…` : c.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in table.rows" :key="r.id" class="clickable" tabindex="0" @click="select(r.id)" @keydown.enter="select(r.id)">
              <td class="sticky-col"><strong>{{ r.name || r.email || "Anonymous" }}</strong><div v-if="r.name && r.email" class="muted small">{{ r.email }}</div></td>
              <td><UiStatus :value="r.statusKey" :label="!reviewable ? 'Sent' : undefined" /></td>
              <td class="nowrap small">{{ fmtDateTime(r.submittedAt) }}</td>
              <td v-if="reviewable" class="nowrap">{{ r.reviewScore !== null ? `★ ${r.reviewScore}` : "" }}</td>
              <td v-for="(cell, i) in r.cells" :key="i" class="cell" :title="cell">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-else class="inbox-panes">
      <aside ref="listEl" class="inbox-list" aria-label="Responses">
        <div v-if="loading && !rows.length" class="stack" style="padding: 14px">
          <div v-for="i in 5" :key="i" class="skeleton" style="height: 54px" />
        </div>
        <div v-else-if="listError" class="empty">
          <h3>Couldn't load responses</h3>
          <p>{{ listError }}</p>
          <button class="btn btn-sm" style="margin-top: 10px" @click="load">Try again</button>
        </div>
        <div v-else-if="!rows.length" class="empty">
          <template v-if="q || starred || mineOnly || status !== 'all'">
            <h3>Nothing matches</h3>
            <p>Try another filter or search.</p>
          </template>
          <template v-else>
            <h3>No responses yet</h3>
            <p>Once people fill in the form, they show up here.</p>
            <NuxtLink v-if="can('editor')" :to="`/forms/${id}/share`" class="btn btn-sm" style="margin-top: 12px">Share the form</NuxtLink>
          </template>
        </div>
        <template v-else>
          <button v-for="r in rows" :key="r.id" class="inbox-row" :data-id="r.id" :aria-current="r.id === selectedId" @click="select(r.id)">
            <div class="row" style="gap: 6px">
              <span class="inbox-name ellipsis grow">{{ label(r) }}</span>
              <span v-if="r.starred" class="inbox-star" aria-label="Starred">★</span>
              <span class="small muted nowrap" :title="fmtDateTime(r.submittedAt ?? r.updatedAt)">{{ timeAgo(r.submittedAt ?? r.updatedAt) }}</span>
            </div>
            <div class="row" style="gap: 6px">
              <UiStatus v-if="reviewable || r.status === 'draft' || r.status === 'withdrawn'" :value="r.status" />
              <span v-if="r.myScore" class="badge tone-yellow" title="Your score">★ {{ r.myScore }}</span>
              <span v-else-if="r.reviewScore !== null" class="badge tone-gray" :title="`${r.reviewers} reviewer(s)`">★ {{ r.reviewScore }}</span>
              <span v-if="r.score !== null && isQuiz" class="badge tone-orange" title="Quiz score">{{ r.score }} pts</span>
              <span v-if="r.own" class="badge tone-purple">You</span>
            </div>
            <p v-if="r.preview" class="inbox-preview">{{ r.preview }}</p>
          </button>
          <div class="inbox-more">
            <button v-if="rows.length < total" class="btn btn-sm btn-block" :disabled="loadingMore" @click="loadMore">
              <span v-if="loadingMore" class="spinner" style="width: 12px; height: 12px" /> Load more ({{ total - rows.length }} left)
            </button>
            <p v-else class="tiny muted" style="text-align: center">{{ total }} response{{ total === 1 ? "" : "s" }} · <kbd>j</kbd>/<kbd>k</kbd> to move</p>
          </div>
        </template>
      </aside>
      <section class="inbox-detail">
        <InboxResponseDetail
          v-if="selectedId"
          :key="selectedId"
          ref="detail"
          :form-id="id"
          :response-id="selectedId"
          :reviewable="reviewable"
          @changed="patchRow"
          @deleted="removeSelected"
          @close="selectedId = null"
          @open="select"
        />
        <div v-else class="empty inbox-pick">
          <h3>Pick a response</h3>
          <p>
            Use <kbd>j</kbd> and <kbd>k</kbd> to move<template v-if="reviewable">, <kbd>a</kbd> <kbd>n</kbd> <kbd>r</kbd> to decide</template>, <kbd>s</kbd> to star.
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
.inbox {
  display: flex;
  flex-direction: column;
  height: calc(100vh - var(--topbar) - 92px);
}
.inbox-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.inbox-filters {
  display: flex;
  gap: 4px;
  overflow-x: auto;
}
.chip {
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 99px;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 550;
  color: var(--text-2);
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.chip:hover {
  background: var(--surface-2);
}
.chip[aria-selected="true"] {
  background: var(--text);
  border-color: var(--text);
  color: #fff;
}
.chip-n {
  font-variant-numeric: tabular-nums;
  opacity: 0.65;
}
.inbox-tools .btn.on {
  background: var(--surface-3);
  border-color: var(--text-2);
}
.inbox-panes {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
}
.inbox-list {
  overflow-y: auto;
  border-right: 1px solid var(--border);
  background: var(--surface);
}
.inbox-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  text-align: left;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: none;
  padding: 10px 14px;
  cursor: pointer;
  border-left: 3px solid transparent;
}
.inbox-row:hover {
  background: var(--surface-2);
}
.inbox-row[aria-current="true"] {
  background: #fff4f5;
  border-left-color: var(--accent);
}
.inbox-name {
  font-weight: 600;
}
.inbox-star {
  color: #f5a623;
}
.inbox-preview {
  font-size: 12px;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.inbox-more {
  padding: 12px 14px 20px;
}
.inbox-detail {
  overflow-y: auto;
  background: var(--surface);
}
.inbox-pick {
  margin-top: 12vh;
}
.inbox-table-wrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.inbox-table {
  flex: 1;
  overflow: auto;
  background: var(--surface);
}
.inbox-table .table th {
  z-index: 2;
  white-space: nowrap;
}
.inbox-table .cell {
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.inbox-table .nowrap,
.nowrap {
  white-space: nowrap;
}
.inbox-table .sticky-col {
  position: sticky;
  left: 0;
  background: var(--surface);
  z-index: 1;
  min-width: 180px;
  box-shadow: 1px 0 0 var(--border);
}
.inbox-table th.sticky-col {
  z-index: 3;
  background: var(--surface-2);
}
.inbox-table tr.clickable {
  cursor: pointer;
}
@media (max-width: 900px) {
  .inbox {
    height: auto;
    min-height: calc(100vh - var(--topbar) - 92px);
  }
  .inbox-panes {
    grid-template-columns: 1fr;
  }
  .inbox-list {
    border-right: 0;
  }
  .inbox.has-selection .inbox-list {
    display: none;
  }
  .inbox:not(.has-selection) .inbox-detail {
    display: none;
  }
}
</style>
