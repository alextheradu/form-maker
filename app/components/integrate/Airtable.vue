<script setup lang="ts">
import { isInput } from "#shared/forms/fields";
import { allFields } from "#shared/forms/logic";
import { RESPONSE_COLUMNS, type AirtableConfig, type IntegrationView } from "#shared/integrations";

const props = defineProps<{ row: IntegrationView | null; /** Just the account, for a record picker. */ accountOnly?: boolean }>();
const emit = defineEmits<{ close: []; saved: [row: IntegrationView] }>();
const { id, form } = useFormAdmin();
const open = ref(true);
type Table = { id: string; name: string; fields: { id: string; name: string; type: string; computed: boolean }[] };

const saved = props.row?.config as AirtableConfig | undefined;
const token = ref("");
const bases = ref<{ id: string; name: string }[]>([]);
const tables = ref<Table[]>([]);
const baseId = ref(saved?.baseId ?? "");
const tableId = ref(saved?.tableId ?? "");
const mapping = ref<Record<string, string>>(Object.fromEntries((saved?.mapping ?? []).map((m) => [m.column, m.source])));
const busy = ref<"bases" | "tables" | "save" | null>(null);
const error = ref<string | null>(null);
const table = computed(() => tables.value.find((t) => t.id === tableId.value));

const questions = computed(() => allFields(form.value!.definition).filter((f) => isInput(f.type)));
const sources = computed(() => [[{ label: "Nothing", value: "none" }], [{ label: "Questions", value: "", type: "label" as const }, ...questions.value.map((f) => ({ label: plain(f.label), value: f.id }))], [{ label: "About the response", value: "", type: "label" as const }, ...RESPONSE_COLUMNS.map((c) => ({ label: c.label, value: c.key as string }))]]);

const ask = <T,>(body: Record<string, unknown>) => api<T>(`/api/forms/${id}/integrations/airtable`, { method: "POST", toast: false, body: { token: token.value.trim() || undefined, integrationId: props.row?.id, ...body } });
async function attempt(kind: NonNullable<typeof busy.value>, run: () => Promise<void>) {
  busy.value = kind;
  error.value = null;
  try {
    await run();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = null;
  }
}
const loadBases = () => attempt("bases", async () => void (bases.value = (await ask<{ bases: typeof bases.value }>({})).bases));
const loadTables = () => attempt("tables", async () => void (tables.value = (await ask<{ tables: Table[] }>({ baseId: baseId.value })).tables));
async function pickBase(next: string) {
  baseId.value = next;
  tableId.value = "";
  await loadTables();
}
/** Columns named like a question are matched up to start with. */
function pickTable(next: string) {
  tableId.value = next;
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  mapping.value = Object.fromEntries(
    table.value!.fields.filter((c) => !c.computed).flatMap((c) => {
      const q = questions.value.find((f) => key(plain(f.label)) === key(c.name) || key(f.ref ?? "") === key(c.name));
      return q ? [[c.id, q.id]] : [];
    }),
  );
}
if (props.row) onMounted(async () => (await loadBases(), await loadTables()));

const canSave = computed(() => (props.accountOnly ? bases.value.length > 0 : !!table.value && Object.values(mapping.value).some((v) => v && v !== "none")));
const save = () =>
  attempt("save", async () => {
    const linked = new Set(table.value?.fields.filter((f) => f.type === "multipleRecordLinks").map((f) => f.id));
    const config: AirtableConfig = {
      baseId: baseId.value,
      baseName: bases.value.find((b) => b.id === baseId.value)?.name ?? saved?.baseName ?? "",
      tableId: tableId.value,
      tableName: table.value?.name ?? "",
      mapping: Object.entries(mapping.value).flatMap(([column, source]) => (source && source !== "none" ? [{ column, source, ...(linked.has(column) ? { linked: true } : {}) }] : [])),
    };
    const secret = token.value.trim() || undefined;
    const { integration } = await api<{ integration: IntegrationView }>(`/api/forms/${id}/integrations${props.row ? `/${props.row.id}` : ""}`, { method: props.row ? "PATCH" : "POST", toast: false, body: { type: "airtable", config, secret } });
    notifySuccess(props.row ? "Saved" : "Airtable connected");
    emit("saved", integration);
    open.value = false;
  });
</script>

<template>
  <USlideover v-model:open="open" title="Airtable" :description="accountOnly ? 'Connect the account your records are in.' : 'Every response becomes a record. Editing a response updates it.'" :ui="{ footer: 'justify-end' }" @after:leave="emit('close')">
    <template #body>
      <div class="grid gap-5">
        <UFormField label="Personal access token">
          <template #description>Make one at <a href="https://airtable.com/create/tokens" target="_blank" rel="noopener" class="text-primary hover:underline">airtable.com/create/tokens</a> with the scopes <code>data.records:read</code>, <code>data.records:write</code> and <code>schema.bases:read</code>, and give it your base. It's stored encrypted.</template>
          <form class="flex gap-2" @submit.prevent="loadBases"><UInput v-model="token" type="password" autocomplete="off" :placeholder="row ? 'Saved. Paste a new one to replace it.' : 'pat…'" /><UButton type="submit" color="neutral" variant="outline" label="Connect" :loading="busy === 'bases'" :disabled="!token.trim() && !row" /></form>
        </UFormField>
        <UAlert v-if="accountOnly && bases.length" color="success" variant="subtle" icon="i-lucide-check" :title="`Connected. It can see ${plural(bases.length, 'base')}.`" />
        <UFormField v-if="bases.length && !accountOnly" label="Base"><USelectMenu :model-value="baseId || undefined" value-key="id" label-key="name" :items="bases" placeholder="Pick a base" @update:model-value="pickBase($event as string)" /></UFormField>
        <UFormField v-if="baseId && (tables.length || busy === 'tables')" label="Table"><USelectMenu :model-value="tableId || undefined" value-key="id" label-key="name" :items="tables" :loading="busy === 'tables'" placeholder="Pick a table" @update:model-value="pickTable($event as string)" /></UFormField>
        <div v-if="table" class="grid gap-2">
          <div class="grid grid-cols-2 gap-3 text-xs text-muted"><span>Airtable column</span><span>Filled with</span></div>
          <div v-for="c in table.fields.filter((x) => !x.computed)" :key="c.id" class="grid grid-cols-2 items-center gap-3">
            <span class="truncate text-sm">{{ c.name }}</span>
            <USelectMenu size="sm" value-key="value" :model-value="mapping[c.id] ?? 'none'" :items="sources" :aria-label="`Source for ${c.name}`" @update:model-value="mapping[c.id] = $event as string" />
          </div>
        </div>
        <UAlert v-if="error" color="error" variant="subtle" :title="error" />
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" :disabled="!canSave" :loading="busy === 'save'" @click="save" />
    </template>
  </USlideover>
</template>
