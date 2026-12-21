<script setup lang="ts">
// Responses as a table: search, filters, column choice, CSV of exactly what's showing.
import type { FieldType, ResponseStatus } from "#shared/forms/types";
import { FIELDS } from "#shared/forms/fields";
import { csvRow } from "#shared/forms/csv";

const props = defineProps<{ kind: "sent" | "partial" }>();
const admin = useFormAdmin();
const { form, can } = admin;
const route = useRoute();
const router = useRouter();
const { ask } = useConfirm();

type Row = { id: string; name: string; email: string; status: string; statusKey: ResponseStatus; submittedAt: string | null; updatedAt: string; starred: boolean; reviewScore: number | null; score: number | null; cells: string[] };
type Column = { key: string; label: string; icon: string; get: (r: Row) => string | number | null };
const { data, refresh } = await useFetch<{ columns: { id: string; label: string; type: FieldType }[]; rows: Row[] }>(`/api/forms/${admin.id}/table${props.kind === "partial" ? "?status=draft" : ""}`, { server: false, key: `table-${admin.id}-${props.kind}` });
const reloading = ref(false);
async function reload() {
  reloading.value = true;
  await refresh();
  reloading.value = false;
}
const rows = computed(() => data.value?.rows ?? []);
const reviewable = computed(() => !!form.value?.settings.reviewable && props.kind === "sent");

const columns = computed<Column[]>(() => [
  { key: "at", label: props.kind === "sent" ? "Submitted" : "Last edited", icon: "i-lucide-clock", get: (r) => (props.kind === "sent" ? r.submittedAt : r.updatedAt) },
  ...(reviewable.value ? [{ key: "status", label: "Status", icon: "i-lucide-circle-dot", get: (r: Row) => r.status }] : []),
  ...(rows.value.some((r) => r.name || r.email) ? [{ key: "who", label: "Respondent", icon: "i-lucide-user-round", get: (r: Row) => r.name || r.email }] : []),
  ...(rows.value.some((r) => r.reviewScore) ? [{ key: "review", label: "Review score", icon: "i-lucide-star", get: (r: Row) => r.reviewScore }] : []),
  ...(data.value?.columns ?? []).map((c, i) => ({ key: c.id, label: plain(c.label), icon: FIELDS[c.type]?.icon ?? "i-lucide-minus", get: (r: Row) => r.cells[i] ?? "" })),
]);

// ---------- filters ----------
const OPS = [
  { label: "contains", value: "contains" },
  { label: "doesn't contain", value: "excludes" },
  { label: "is", value: "is" },
  { label: "is empty", value: "empty" },
  { label: "isn't empty", value: "filled" },
  { label: "is more than", value: "gt" },
  { label: "is less than", value: "lt" },
] as const;
type Filter = { column: string; op: (typeof OPS)[number]["value"]; value: string };
const query = ref("");
const filters = ref<Filter[]>([]);
const starredOnly = ref(false);
const sort = ref<{ key: string; dir: 1 | -1 }>({ key: "at", dir: -1 });
const hidden = ref(new Set<string>());
const visible = computed(() => columns.value.filter((c) => !hidden.value.has(c.key)));
const byKey = computed(() => new Map(columns.value.map((c) => [c.key, c])));

function passes(f: Filter, r: Row) {
  const raw = byKey.value.get(f.column)?.get(r) ?? "";
  const text = String(raw).toLowerCase();
  const want = f.value.trim().toLowerCase();
  if (f.op === "empty") return !text;
  if (f.op === "filled") return !!text;
  if (!want) return true;
  if (f.op === "contains") return text.includes(want);
  if (f.op === "excludes") return !text.includes(want);
  if (f.op === "is") return text === want;
  const [a, b] = [parseFloat(text.replace(/[^\d.-]/g, "")), parseFloat(want)];
  return f.op === "gt" ? a > b : a < b;
}
const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  const get = byKey.value.get(sort.value.key)?.get;
  const out = rows.value.filter((r) => (!starredOnly.value || r.starred) && (!q || `${r.name} ${r.email} ${r.cells.join(" ")}`.toLowerCase().includes(q)) && filters.value.every((f) => passes(f, r)));
  return get ? out.sort((a, b) => String(get(a) ?? "").localeCompare(String(get(b) ?? ""), undefined, { numeric: true }) * sort.value.dir) : out;
});
const sortBy = (key: string) => (sort.value = { key, dir: sort.value.key === key && sort.value.dir === -1 ? 1 : -1 });

const PER_PAGE = 50;
const page = ref(1);
watch([query, filters, starredOnly], () => (page.value = 1), { deep: true });
const pageRows = computed(() => shown.value.slice((page.value - 1) * PER_PAGE, page.value * PER_PAGE));

// ---------- picking rows ----------
const picked = ref(new Set<string>());
const pick = (id: string, on: boolean) => (picked.value = new Set(on ? [...picked.value, id] : [...picked.value].filter((x) => x !== id)));
const pickAll = (on: boolean) => (picked.value = new Set(on ? shown.value.map((r) => r.id) : []));
async function removePicked() {
  const ids = [...picked.value];
  if (!(await ask({ title: `Delete ${plural(ids.length, "response")}?`, body: "The answers and uploads are deleted for good.", confirm: "Delete", danger: true }))) return;
  for (const id of ids) await api(`/api/forms/${admin.id}/responses/${id}`, { method: "DELETE" });
  picked.value = new Set();
  notifySuccess("Deleted");
  refresh();
}
function exportCsv() {
  const chosen = picked.value.size ? shown.value.filter((r) => picked.value.has(r.id)) : shown.value;
  const lines = [csvRow(["Response ID", ...visible.value.map((c) => c.label)]), ...chosen.map((r) => csvRow([r.id, ...visible.value.map((c) => String(c.get(r) ?? ""))]))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" }));
  a.download = `${form.value!.slug}-responses.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
const exportMenu = [[{ label: "CSV", description: "What's showing", icon: "i-lucide-file-spreadsheet", onSelect: exportCsv }, { label: "JSON", description: "Every response", icon: "i-lucide-braces", to: `/api/forms/${admin.id}/export?format=json`, external: true, target: "_blank" }]];
const columnMenu = computed(() => [columns.value.map((c) => ({ label: c.label, type: "checkbox" as const, checked: !hidden.value.has(c.key), onUpdateChecked: (on: boolean) => (hidden.value = new Set(on ? [...hidden.value].filter((k) => k !== c.key) : [...hidden.value, c.key])), onSelect: (e: Event) => e.preventDefault() }))]);

const openId = computed({ get: () => (typeof route.query.r === "string" ? route.query.r : null), set: (r) => router.replace({ query: { ...route.query, r: r ?? undefined } }) });
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex flex-wrap items-center gap-2 px-4 py-3">
      <UInput v-model="query" icon="i-lucide-search" size="sm" placeholder="Search" class="w-56" />
      <UPopover :content="{ align: 'start' }" :ui="{ content: 'w-120 max-w-[90vw] p-3' }">
        <UButton size="sm" color="neutral" :variant="filters.length ? 'subtle' : 'outline'" icon="i-lucide-list-filter" :label="filters.length ? `Filter (${filters.length})` : 'Filter'" />
        <template #content>
          <div class="grid gap-2">
            <div v-for="(f, i) in filters" :key="i" class="flex gap-1.5">
              <USelectMenu v-model="f.column" size="sm" value-key="key" label-key="label" :items="columns" class="w-40" aria-label="Column" />
              <USelect v-model="f.op" size="sm" :items="[...OPS]" class="w-36" aria-label="Comparison" />
              <UInput v-if="f.op !== 'empty' && f.op !== 'filled'" v-model="f.value" size="sm" placeholder="Value" class="flex-1" aria-label="Value" />
              <span v-else class="flex-1" />
              <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Remove filter" @click="filters.splice(i, 1)" />
            </div>
            <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-plus" label="Add filter" class="justify-self-start" @click="filters.push({ column: columns.at(-1)!.key, op: 'contains', value: '' })" />
          </div>
        </template>
      </UPopover>
      <UDropdownMenu :items="columnMenu" :ui="{ content: 'max-h-96 w-60' }"><UButton size="sm" color="neutral" variant="outline" icon="i-lucide-columns-3" label="Columns" /></UDropdownMenu>
      <UButton v-if="kind === 'sent'" size="sm" color="neutral" :variant="starredOnly ? 'subtle' : 'outline'" icon="i-lucide-star" label="Starred" :aria-pressed="starredOnly" @click="starredOnly = !starredOnly" />
      <span class="flex-1 text-right text-xs text-muted">{{ picked.size ? `${picked.size} selected` : plural(shown.length, "response") }}</span>
      <UButton v-if="picked.size && can('editor')" size="sm" color="error" variant="outline" icon="i-lucide-trash-2" label="Delete" @click="removePicked" />
      <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Refresh" :loading="reloading" @click="reload" />
      <UDropdownMenu :items="exportMenu" :content="{ align: 'end' }"><UButton size="sm" color="neutral" variant="outline" icon="i-lucide-download" label="Export" /></UDropdownMenu>
    </div>

    <div v-if="!data" class="grid gap-2 px-4"><USkeleton v-for="i in 8" :key="i" class="h-9" /></div>
    <UEmpty v-else-if="!rows.length" class="mx-4" icon="i-lucide-inbox" :title="kind === 'sent' ? 'No responses yet' : 'Nothing in progress'" :description="kind === 'sent' ? 'Share your form and they show up here.' : 'Responses people started but haven\'t sent show up here.'" :actions="kind === 'sent' ? [{ label: 'Share the form', to: `/forms/${admin.id}/share` }] : []" />
    <div v-else class="min-h-0 flex-1 overflow-auto border-t border-default">
      <table class="results-table">
        <thead>
          <tr>
            <th class="w-10"><UCheckbox :model-value="picked.size === 0 ? false : picked.size === shown.length ? true : 'indeterminate'" aria-label="Select all" @update:model-value="pickAll($event === true)" /></th>
            <th v-for="c in visible" :key="c.key" :aria-sort="sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined">
              <button type="button" @click="sortBy(c.key)"><UIcon :name="c.icon" class="size-3.5 shrink-0 text-dimmed" /><span class="truncate">{{ c.label }}</span><UIcon v-if="sort.key === c.key" :name="sort.dir === 1 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-3 shrink-0" /></button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in pageRows" :key="r.id" tabindex="0" :data-open="openId === r.id || undefined" @click="openId = r.id" @keydown.enter="openId = r.id">
            <td @click.stop><UCheckbox :model-value="picked.has(r.id)" :aria-label="`Select response from ${r.name || 'anonymous'}`" @update:model-value="pick(r.id, $event === true)" /></td>
            <td v-for="c in visible" :key="c.key">
              <template v-if="c.key === 'at'">{{ fmtDateTime(c.get(r) as string) }}</template>
              <ResultsStatus v-else-if="c.key === 'status'" :value="r.statusKey" />
              <template v-else>{{ c.get(r) }}</template>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!shown.length" class="py-12 text-center text-sm text-muted">No responses match these filters</p>
    </div>
    <div v-if="shown.length > PER_PAGE" class="flex justify-center border-t border-default py-2"><UPagination v-model:page="page" size="sm" :total="shown.length" :items-per-page="PER_PAGE" /></div>
    <ResultsDetail v-model:id="openId" :form-id="admin.id" :ids="shown.map((r) => r.id)" @changed="refresh()" />
  </div>
</template>

<style>
.results-table {
  border-collapse: separate;
  border-spacing: 0;
  min-width: 100%;
  font-size: 13px;
}
.results-table :is(th, td) {
  height: 38px;
  max-width: 280px;
  padding: 0 12px;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-bottom: 1px solid var(--ui-border);
  border-right: 1px solid var(--ui-border);
  background: var(--ui-bg);
}
.results-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 0;
  font-weight: 500;
  background: var(--ui-bg-muted);
}
.results-table th:first-child {
  padding: 0 12px;
}
.results-table th > button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 37px;
  padding: 0 12px;
  cursor: pointer;
}
.results-table tbody tr {
  cursor: pointer;
}
.results-table tbody tr:is(:hover, :focus-visible, [data-open]) td {
  background: var(--ui-bg-muted);
}
</style>
