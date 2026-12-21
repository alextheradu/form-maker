<script setup lang="ts">
import type { FormField, PickerSource } from "#shared/forms/types";
import { isInput } from "#shared/forms/fields";
import { allFields } from "#shared/forms/logic";
import type { FormRow } from "~/composables/useForms";
import type { EditorForm } from "~/composables/useFormAdmin";

const props = defineProps<{ field: FormField }>();
const editor = useEditor();
const { id } = useFormAdmin();
const source = computed(() => props.field.picker);
const set = (picker: PickerSource | undefined) => editor.patchField(props.field.id, { picker });
const NONE = "none";

// ---------- another form's responses ----------
const forms = ref<FormRow[]>([]);
const columns = ref<{ label: string; value: string }[]>([]);
const formId = ref(source.value?.from === "form" ? source.value.formId : undefined);
async function loadFields() {
  if (!formId.value) return;
  const { form } = await api<{ form: EditorForm }>(`/api/forms/${formId.value}`);
  columns.value = allFields(form.definition).filter((f) => isInput(f.type) && f.type !== "password").map((f) => ({ label: plain(f.label), value: f.id }));
}
async function pickForm(next: string) {
  formId.value = next;
  await loadFields();
  const label = columns.value[0]?.value;
  set(label ? { from: "form", formId: next, labelField: label } : undefined);
}

// ---------- Airtable ----------
type Table = { id: string; name: string; fields: { id: string; name: string }[] };
const connectionId = ref(source.value?.from === "airtable" ? source.value.connectionId : undefined);
const baseId = ref(source.value?.from === "airtable" ? source.value.baseId : undefined);
const tableId = ref(source.value?.from === "airtable" ? source.value.tableId : undefined);
const bases = ref<{ id: string; name: string }[]>([]);
const tables = ref<Table[]>([]);
const loading = ref(false);
const airtable = <T,>(body: object) => api<T>(`/api/forms/${id}/integrations/airtable`, { method: "POST", body: { integrationId: connectionId.value, ...body } });
async function loadBases() {
  bases.value = [];
  if (!connectionId.value) return;
  loading.value = true;
  bases.value = (await airtable<{ bases: typeof bases.value }>({}).catch(() => ({ bases: [] }))).bases;
  loading.value = false;
}
async function loadTables() {
  tables.value = [];
  if (!baseId.value) return;
  loading.value = true;
  tables.value = (await airtable<{ tables: Table[] }>({ baseId: baseId.value }).catch(() => ({ tables: [] }))).tables;
  loading.value = false;
}
const table = computed(() => tables.value.find((t) => t.id === tableId.value));
function pickTable(next: string) {
  tableId.value = next;
  const first = table.value?.fields[0];
  if (first) set({ from: "airtable", connectionId: connectionId.value!, baseId: baseId.value!, tableId: next, labelField: first.id, labelName: first.name });
}
function pickLabel(next: string) {
  if (source.value?.from === "airtable") set({ ...source.value, labelField: next, labelName: table.value!.fields.find((f) => f.id === next)!.name });
}

onMounted(async () => {
  if (props.field.type === "submission_picker") {
    forms.value = (await api<{ forms: FormRow[] }>("/api/forms")).forms;
    await loadFields();
  } else {
    await loadBases();
    await loadTables();
  }
});
const detailItems = computed(() => [{ label: "Nothing", value: NONE }, ...(source.value?.from === "airtable" ? (table.value?.fields ?? []).map((f) => ({ label: f.name, value: f.id })) : columns.value)]);
const setDetail = (v: string) => set({ ...source.value!, detailField: v === NONE ? undefined : v } as PickerSource);
</script>

<template>
  <template v-if="field.type === 'submission_picker'">
    <UFormField label="Form"><USelectMenu :model-value="formId" value-key="id" label-key="title" :items="forms" placeholder="Pick a form" @update:model-value="pickForm($event as string)" /></UFormField>
    <template v-if="source?.from === 'form'">
      <UFormField label="Show"><USelectMenu :model-value="source.labelField" value-key="value" :items="columns" @update:model-value="set({ ...source, labelField: $event as string })" /></UFormField>
      <UFormField label="And underneath"><USelectMenu :model-value="source.detailField ?? NONE" value-key="value" :items="detailItems" @update:model-value="setDetail($event as string)" /></UFormField>
      <PanelToggle label="Accepted responses only" :model-value="source.acceptedOnly" @update:model-value="set({ ...source, acceptedOnly: $event || undefined })" />
    </template>
  </template>
  <template v-else>
    <UFormField label="Airtable account"><EditorConnectionSelect v-model="connectionId" type="airtable" @update:model-value="((baseId = undefined), (tableId = undefined), set(undefined), loadBases())" /></UFormField>
    <UFormField v-if="connectionId" label="Base"><USelectMenu :model-value="baseId" value-key="id" label-key="name" :items="bases" :loading="loading" placeholder="Pick a base" @update:model-value="((baseId = $event as string), (tableId = undefined), set(undefined), loadTables())" /></UFormField>
    <UFormField v-if="baseId" label="Table"><USelectMenu :model-value="tableId" value-key="id" label-key="name" :items="tables" :loading="loading" placeholder="Pick a table" @update:model-value="pickTable($event as string)" /></UFormField>
    <template v-if="source?.from === 'airtable' && table">
      <UFormField label="Show"><USelectMenu :model-value="source.labelField" value-key="id" label-key="name" :items="table.fields" @update:model-value="pickLabel($event as string)" /></UFormField>
      <UFormField label="And underneath"><USelectMenu :model-value="source.detailField ?? NONE" value-key="value" :items="detailItems" @update:model-value="setDetail($event as string)" /></UFormField>
    </template>
  </template>
  <UFormField label="Pick at most"><PanelNum :model-value="field.max ?? 1" :min="1" :max="50" :step="1" @update:model-value="editor.patchField(field.id, { max: $event ?? 1 })" /></UFormField>
  <p v-if="source" class="text-xs text-muted">Anyone who can open this form can search what's shown here.</p>
</template>
