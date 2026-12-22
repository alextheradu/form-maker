<script setup lang="ts">
// Everyone in order of their average score.
import type { ResponseStatus } from "#shared/forms/types";
import { csvRow } from "#shared/forms/csv";

type Row = { id: string; name: string; status: string; statusKey: ResponseStatus; submittedAt: string | null; total: number | null; parts: Record<string, number>; reviewers: number; waiting: boolean };
const admin = useFormAdmin();
const { form, can } = admin;
const { data, refresh } = await useFetch<{ questions: { id: string; label: string; weight: number }[]; rows: Row[] }>(`/api/forms/${admin.id}/ranking`, { server: false, key: `ranking-${admin.id}` });
const undecided = ref(false);
const rows = computed(() => (data.value?.rows ?? []).filter((r) => !undecided.value || !["accepted", "rejected"].includes(r.statusKey)));
/** Equal scores share a place. */
const places = computed(() => new Map(rows.value.filter((r) => r.total !== null).map((r, _, all) => [r.id, all.findIndex((x) => x.total === r.total) + 1])));
const scored = computed(() => places.value.size);
const waiting = computed(() => rows.value.filter((r) => r.waiting));

// Scores move people around, so the order used for "next" is fixed while someone is open.
const openId = ref<string | null>(null);
const order = ref<string[]>([]);
function openRow(id: string, list: Row[]) {
  order.value = list.map((r) => r.id);
  openId.value = id;
}
function exportCsv() {
  const qs = data.value!.questions;
  const lines = [csvRow(["Place", "Name", "Total", ...qs.map((q) => plain(q.label)), "Reviewers", "Status", "Response ID"]), ...rows.value.map((r) => csvRow([String(places.value.get(r.id) ?? ""), r.name, r.total?.toFixed(2) ?? "", ...qs.map((q) => r.parts[q.id]?.toFixed(2) ?? ""), String(r.reviewers), r.status, r.id]))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" }));
  a.download = `${form.value!.slug}-ranking.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex flex-wrap items-center gap-2 px-4 py-3">
      <UButton v-if="can('reviewer') && rows.length" size="sm" icon="i-lucide-star" :label="waiting.length ? `Score ${waiting.length} left` : 'You\'ve scored everyone'" :disabled="!waiting.length" @click="openRow(waiting[0]!.id, waiting)" />
      <UCheckbox v-model="undecided" label="Hide decided" size="sm" class="ml-1" />
      <span class="flex-1 text-right text-xs text-muted">{{ scored }} of {{ rows.length }} scored</span>
      <UButton v-if="can('editor')" size="sm" color="neutral" variant="outline" icon="i-lucide-sliders-horizontal" label="What's scored" :to="`/forms/${admin.id}/settings?section=reviewing`" />
      <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-download" label="Export" :disabled="!rows.length" @click="exportCsv" />
    </div>
    <div v-if="!data" class="grid gap-2 px-4"><USkeleton v-for="i in 8" :key="i" class="h-9" /></div>
    <UEmpty v-else-if="!rows.length" class="mx-4" icon="i-lucide-trophy" title="Nobody to rank yet" :description="undecided ? 'Everyone has a decision.' : 'Responses show up here as they come in.'" />
    <div v-else class="min-h-0 flex-1 overflow-auto border-t border-default">
      <table class="results-table ranking">
        <thead>
          <tr>
            <th class="w-14">Place</th>
            <th>Respondent</th>
            <th>Total</th>
            <th v-for="q in data.questions" :key="q.id" :title="plain(q.label)">{{ plain(q.label) }}<span v-if="q.weight > 1" class="font-normal text-muted"> x{{ q.weight }}</span></th>
            <th>Reviewers</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" tabindex="0" :data-open="openId === r.id || undefined" @click="openRow(r.id, rows)" @keydown.enter="openRow(r.id, rows)">
            <td class="tabular-nums" :class="places.get(r.id) ? 'font-medium' : 'text-dimmed'">{{ places.get(r.id) ?? "" }}</td>
            <td>{{ r.name || "Anonymous" }}</td>
            <td>
              <span v-if="r.total !== null" class="flex items-center gap-2.5"><span class="w-7 font-medium tabular-nums">{{ r.total.toFixed(1) }}</span><span class="h-1.5 w-20 overflow-hidden rounded-full bg-accented"><span class="block h-full rounded-full bg-primary" :style="{ width: `${r.total * 20}%` }" /></span></span>
              <span v-else class="text-dimmed">Not scored</span>
            </td>
            <td v-for="q in data.questions" :key="q.id" class="tabular-nums">{{ r.parts[q.id]?.toFixed(1) ?? "" }}</td>
            <td class="tabular-nums">{{ r.reviewers || "" }}</td>
            <td><ResultsStatus :value="r.statusKey" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <ResultsDetail v-model:id="openId" :form-id="admin.id" :ids="order" @changed="refresh()" />
  </div>
</template>

<style>
.results-table.ranking th {
  padding: 0 12px;
}
</style>
