<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useHead({ title: "My responses" });
type Row = { id: string; slug: string; title: string; status: string; statusLabel: string; submittedAt: string | null; updatedAt: string; open: boolean };
const { data, pending, error, refresh } = await useFetch<Row[]>("/api/my", { headers: useRequestHeaders(["cookie"]) as HeadersInit });
</script>

<template>
  <div class="page page-narrow">
    <div class="stack stack-sm" style="margin-bottom: 20px">
      <h1>My responses</h1>
      <p class="text-2">Forms you've filled in while signed in, and where each one is at.</p>
    </div>
    <div v-if="pending" class="stack">
      <div v-for="i in 3" :key="i" class="skeleton" style="height: 58px" />
    </div>
    <div v-else-if="error" class="card empty">
      <h3>Couldn't load your responses</h3>
      <button class="btn" style="margin-top: 10px" @click="refresh()">Try again</button>
    </div>
    <div v-else-if="!data?.length" class="card empty">
      <h3>Nothing here yet</h3>
      <p>When you fill in a form while signed in, it shows up here so you can check on it or edit it.</p>
    </div>
    <ul v-else class="my-list card">
      <li v-for="r in data" :key="r.id">
        <NuxtLink :to="`/f/${r.slug}`" class="my-row">
          <div class="grow" style="min-width: 0">
            <div class="ellipsis" style="font-weight: 600">{{ r.title }}</div>
            <div class="muted small">
              <template v-if="r.submittedAt">Sent {{ fmtDateTime(r.submittedAt) }}</template>
              <template v-else>Started {{ timeAgo(r.updatedAt) }}</template>
              <template v-if="!r.open"> · form closed</template>
            </div>
          </div>
          <UiStatus :value="r.status" :label="r.statusLabel" />
          <span class="muted" aria-hidden="true">→</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>

<style>
.my-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow: hidden;
}
.my-list li + li {
  border-top: 1px solid var(--border);
}
.my-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  text-decoration: none;
}
.my-row:hover {
  background: var(--surface-2);
}
</style>
