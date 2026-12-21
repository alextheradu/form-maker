// The state of the form editor: what's on the canvas, what's selected, undo, and every change that
// can be made to the draft. Components call these; nothing else edits the definition's structure.

import type { InjectionKey } from "vue";
import type { Ending, FormField, FormPage } from "#shared/forms/types";
import { insertField, moveField, removeField, toRows, type Drop } from "#shared/forms/rows";
import { newId, opt } from "#shared/forms/fields";
import type { OptionList } from "~/components/form/context";

export type Screen = { kind: "cover" } | { kind: "page"; id: string } | { kind: "ending"; id: string };
/** What's being dragged: something new from the palette, or a field already on the page. */
export type Dragging = { item: PaletteItem; field: FormField } | { field: FormField };

export type Editor = ReturnType<typeof createEditor>;
const KEY: InjectionKey<Editor> = Symbol("editor");
const HISTORY_MAX = 100;

export function createEditor(admin: ReturnType<typeof useFormAdmin>) {
  const form = computed(() => admin.form.value!);
  const def = computed(() => form.value.definition);
  const readonly = computed(() => !admin.can("editor"));

  // ---------- what's showing ----------
  const screen = ref<Screen>(def.value.welcome?.enabled ? { kind: "cover" } : { kind: "page", id: def.value.pages[0]!.id });
  const selectedId = ref<string | null>(null);
  const page = computed(() => (screen.value.kind === "page" ? def.value.pages.find((p) => p.id === (screen.value as { id: string }).id) : undefined));
  const ending = computed(() => (screen.value.kind === "ending" ? def.value.endings?.find((e) => e.id === (screen.value as { id: string }).id) : undefined));
  const selected = computed(() => page.value?.fields.find((f) => f.id === selectedId.value) ?? null);
  const dragging = shallowRef<Dragging | null>(null);
  const focusOptionId = ref<string | null>(null);

  function show(next: Screen) {
    screen.value = next;
    selectedId.value = null;
  }
  // Undo, discarding edits or restoring a version can remove whatever was showing.
  watch(def, () => {
    const gone = (screen.value.kind === "page" && !page.value) || (screen.value.kind === "ending" && !ending.value) || (screen.value.kind === "cover" && !def.value.welcome?.enabled);
    if (gone) show({ kind: "page", id: def.value.pages[0]!.id });
  });

  // ---------- undo ----------
  const snapshot = () => JSON.stringify({ title: form.value.title, description: form.value.description, definition: form.value.definition, theme: form.value.theme });
  const past = ref([snapshot()]);
  const at = ref(0);
  const record = debounce(() => {
    const now = snapshot();
    if (now === past.value[at.value]) return;
    past.value = [...past.value.slice(0, at.value + 1), now].slice(-HISTORY_MAX);
    at.value = past.value.length - 1;
  }, 400);
  watch(() => [form.value.title, form.value.description, form.value.definition, form.value.theme], () => record(), { deep: true });
  function travel(to: number) {
    record.flush();
    const saved = past.value[to];
    if (!saved || readonly.value) return;
    at.value = to;
    Object.assign(form.value, JSON.parse(saved));
  }
  const undo = () => {
    record.flush();
    travel(at.value - 1);
  };
  const redo = () => travel(at.value + 1);

  // ---------- fields ----------
  function editFields(p: FormPage, fields: FormField[]) {
    p.fields = fields;
  }
  /** Adds a field where asked, or after the selected one, or at the end of the page. */
  function addField(field: FormField, where?: Drop) {
    const target = page.value ?? def.value.pages.at(-1)!;
    if (target.kind === "review") return;
    if (!page.value) show({ kind: "page", id: target.id });
    const rows = toRows(target.fields);
    const after = rows.findIndex((r) => r.some((f) => f.id === selectedId.value));
    editFields(target, insertField(target.fields, field, where ?? { row: after === -1 ? rows.length : after + 1 }));
    selectedId.value = field.id;
  }
  function placeField(id: string, where: Drop) {
    if (page.value) editFields(page.value, moveField(page.value.fields, id, where));
  }
  function patchField(id: string, patch: Partial<FormField>) {
    for (const p of def.value.pages) {
      const f = p.fields.find((x) => x.id === id);
      if (!f) continue;
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === "" || v === false) delete f[k as keyof FormField];
        else (f as Record<string, unknown>)[k] = v;
      }
      if (patch.label === "") f.label = "";
    }
  }
  function changeType(id: string, item: PaletteItem) {
    const p = page.value;
    if (p) p.fields = p.fields.map((f) => (f.id === id ? { ...switchType(f, item.type), ...(item.type === f.type ? {} : { ...item.with?.(), label: f.label }) } : f));
  }
  function duplicateField(id: string) {
    const p = page.value;
    const source = p?.fields.find((f) => f.id === id);
    if (!p || !source) return;
    const copy = cloneField(source);
    editFields(p, insertField(p.fields, copy, { row: toRows(p.fields).findIndex((r) => r.some((f) => f.id === id)) + 1 }));
    selectedId.value = copy.id;
  }
  function deleteField(id: string) {
    const p = page.value;
    if (!p) return;
    const i = p.fields.findIndex((f) => f.id === id);
    editFields(p, removeField(p.fields, id));
    selectedId.value = p.fields[Math.min(i, p.fields.length - 1)]?.id ?? null;
  }
  function moveToPage(id: string, pageId: string) {
    const to = def.value.pages.find((p) => p.id === pageId);
    const field = selected.value?.id === id ? selected.value : undefined;
    if (!to || !page.value || !field) return;
    editFields(page.value, removeField(page.value.fields, id));
    editFields(to, insertField(to.fields, field, { row: toRows(to.fields).length }));
    show({ kind: "page", id: pageId });
    selectedId.value = id;
  }
  function step(by: number) {
    const fields = page.value?.fields ?? [];
    const i = fields.findIndex((f) => f.id === selectedId.value);
    selectedId.value = fields[Math.max(0, Math.min(fields.length - 1, i + by))]?.id ?? null;
  }

  // ---------- options ----------
  function renameOption(fieldId: string, list: OptionList, id: string, label: string) {
    const o = def.value.pages.flatMap((p) => p.fields).find((f) => f.id === fieldId)?.[list]?.find((x) => x.id === id);
    if (o) o.label = label;
  }
  function addOption(field: FormField, list: OptionList, afterId?: string) {
    const items = (field[list] ??= []);
    const word = field.type === "matrix" && list === "options" ? "Row" : list === "columns" ? "Column" : "Option";
    const fresh = { ...opt(afterId ? "" : `${word} ${items.length + 1}`), ...(field.type === "table" ? { kind: "text" as const } : {}) };
    items.splice(afterId ? items.findIndex((o) => o.id === afterId) + 1 : items.length, 0, fresh);
    focusOptionId.value = fresh.id;
  }
  function removeOption(field: FormField, list: OptionList, id: string) {
    const items = field[list] ?? [];
    if (items.length <= 1) return;
    const i = items.findIndex((o) => o.id === id);
    items.splice(i, 1);
    focusOptionId.value = items[Math.max(0, i - 1)]!.id;
  }

  // ---------- pages and endings ----------
  function addPage(kind: "form" | "review" = "form", start: Partial<FormPage> = {}) {
    const fresh: FormPage = kind === "review" ? { id: newId("p_"), kind, title: "Review your answers", fields: [] } : { id: newId("p_"), fields: [], ...start };
    const i = def.value.pages.findIndex((p) => p.id === page.value?.id);
    def.value.pages.splice(kind === "review" || i === -1 ? def.value.pages.length : i + 1, 0, fresh);
    show({ kind: "page", id: fresh.id });
    selectedId.value = fresh.fields[0]?.id ?? null;
  }
  function duplicatePage(id: string) {
    const i = def.value.pages.findIndex((p) => p.id === id);
    const source = def.value.pages[i]!;
    const { jumps: _, ...rest } = structuredClone(toRaw(source));
    const copy: FormPage = { ...rest, id: newId("p_"), fields: source.fields.map(cloneField) };
    def.value.pages.splice(i + 1, 0, copy);
    show({ kind: "page", id: copy.id });
  }
  /** Rules elsewhere may still point here; they're dropped so the form keeps working. */
  function dropJumpsTo(target: string) {
    for (const p of def.value.pages) {
      p.jumps = p.jumps?.filter((j) => j.to !== target);
      if (!p.jumps?.length) delete p.jumps;
    }
  }
  function deletePage(id: string) {
    if (def.value.pages.length <= 1) return;
    const i = def.value.pages.findIndex((p) => p.id === id);
    def.value.pages.splice(i, 1);
    dropJumpsTo(id);
    show({ kind: "page", id: def.value.pages[Math.max(0, i - 1)]!.id });
  }
  function toggleCover(on: boolean) {
    def.value.welcome = { ...def.value.welcome, enabled: on };
    show(on ? { kind: "cover" } : { kind: "page", id: def.value.pages[0]!.id });
  }
  function addEnding() {
    const fresh: Ending = { id: newId("e_"), title: "Thank you!", body: "Your response has been recorded." };
    (def.value.endings ??= []).push(fresh);
    show({ kind: "ending", id: fresh.id });
  }
  function duplicateEnding(id: string) {
    const list = def.value.endings ?? [];
    const i = list.findIndex((e) => e.id === id);
    const copy = { ...structuredClone(toRaw(list[i]!)), id: newId("e_") };
    list.splice(i + 1, 0, copy);
    show({ kind: "ending", id: copy.id });
  }
  function deleteEnding(id: string) {
    def.value.endings = (def.value.endings ?? []).filter((e) => e.id !== id);
    dropJumpsTo(`end:${id}`);
    show({ kind: "page", id: def.value.pages.at(-1)!.id });
  }

  return {
    form,
    def,
    readonly,
    screen,
    show,
    page,
    ending,
    selected,
    selectedId,
    dragging,
    focusOptionId,
    undo,
    redo,
    canUndo: computed(() => at.value > 0),
    canRedo: computed(() => at.value < past.value.length - 1),
    addField,
    placeField,
    patchField,
    changeType,
    duplicateField,
    deleteField,
    moveToPage,
    step,
    renameOption,
    addOption,
    removeOption,
    addPage,
    duplicatePage,
    deletePage,
    toggleCover,
    addEnding,
    duplicateEnding,
    deleteEnding,
  };
}

export const provideEditor = (editor: Editor) => provide(KEY, editor);
export function useEditor(): Editor {
  const editor = inject(KEY);
  if (!editor) throw new Error("useEditor() outside the editor");
  return editor;
}
