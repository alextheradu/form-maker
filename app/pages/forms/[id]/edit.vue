<script setup lang="ts">
// The builder: outline (pages, questions, endings, calculations) | live canvas | properties.
import { VueDraggable } from "vue-draggable-plus";
import type { FieldType, FormField, FormPage } from "#shared/forms/types";
import { FIELDS, isInput, newField, newId } from "#shared/forms/fields";
import type { RunForm } from "~/components/form/Run.vue";

const ctx = useFormAdmin();
const { form, problems } = ctx;
const { confirm } = useConfirm();
const def = computed(() => form.value!.definition);

type Sel = { kind: "welcome" } | { kind: "page"; id: string } | { kind: "field"; id: string } | { kind: "ending"; id: string } | { kind: "variables" };
const sel = ref<Sel>({ kind: "page", id: def.value.pages[0]!.id });

const pageOf = (fieldId: string) => def.value.pages.find((p) => p.fields.some((f) => f.id === fieldId));
const selField = computed(() => (sel.value.kind === "field" ? (def.value.pages.flatMap((p) => p.fields).find((f) => f.id === (sel.value as { id: string }).id) ?? null) : null));
const selPage = computed(() => {
  if (sel.value.kind === "page") return def.value.pages.find((p) => p.id === (sel.value as { id: string }).id) ?? null;
  if (sel.value.kind === "field") return pageOf(sel.value.id) ?? null;
  return null;
});
const selEnding = computed(() => (sel.value.kind === "ending" ? (def.value.endings?.find((e) => e.id === (sel.value as { id: string }).id) ?? null) : null));
// Keep the selection valid when things are deleted or the draft is replaced (discard).
watch(
  () => [sel.value, def.value] as const,
  () => {
    const s = sel.value;
    const ok = s.kind === "welcome" || s.kind === "variables" || (s.kind === "page" && selPage.value) || (s.kind === "field" && selField.value) || (s.kind === "ending" && selEnding.value);
    if (!ok) sel.value = { kind: "page", id: def.value.pages[0]!.id };
  },
  { deep: true },
);

// ---------- canvas ----------
const device = ref<"desktop" | "mobile">("desktop");
const runForm = computed<RunForm>(() => {
  const f = form.value!;
  return {
    id: f.id,
    slug: f.slug,
    title: f.title,
    description: f.description,
    definition: f.definition,
    theme: f.theme,
    settings: { showProgress: f.settings.showProgress, allowBack: f.settings.allowBack, saveDrafts: false, captcha: false, labels: f.settings.labels, confirmation: f.settings.confirmation },
    versionId: null,
  };
});
const view = computed(() => {
  const s = sel.value;
  if (s.kind === "welcome") return { kind: "welcome" as const };
  if (s.kind === "ending") return { kind: "ending" as const, endingId: s.id };
  return { kind: "page" as const, pageId: selPage.value?.id ?? def.value.pages[0]!.id };
});
// Endings are rendered once per view, so remount when the selected ending's content changes.
// Choice inputs fix their option order when they mount, so remount when the selected field's options change.
const canvasKey = computed(() => (selEnding.value ? `e-${JSON.stringify(selEnding.value)}` : `run-${(selField.value?.options ?? []).map((o) => o.id).join(".")}`));
// Bring the selection into view in the outline and on the canvas.
watch(
  () => (sel.value as { id?: string }).id,
  () =>
    nextTick(() => {
      setTimeout(() => {
        document.querySelector(".b-outline .b-item.active, .b-outline .b-page-head.active")?.scrollIntoView({ block: "nearest" });
        document.querySelector(".b-device .fw-selected")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 350);
    }),
);
const dismissed = ref<Set<string>>(new Set());
const shownProblems = computed(() => problems.value.filter((p) => !dismissed.value.has(p)));

// ---------- adding ----------
const palette = ref(false);
const groups = paletteGroups();
function addField(type: FieldType) {
  const field = newField(type);
  let page = selPage.value ?? def.value.pages[def.value.pages.length - 1]!;
  let at = page.fields.length;
  const s = sel.value;
  if (s.kind === "field") at = page.fields.findIndex((f) => f.id === s.id) + 1;
  if (sel.value.kind === "ending" || sel.value.kind === "welcome" || sel.value.kind === "variables") {
    page = def.value.pages[def.value.pages.length - 1]!;
    at = page.fields.length;
  }
  page.fields.splice(at, 0, field);
  palette.value = false;
  sel.value = { kind: "field", id: field.id };
}
function addPage() {
  const page: FormPage = { id: newId("p_"), fields: [] };
  const i = selPage.value ? def.value.pages.indexOf(selPage.value) + 1 : def.value.pages.length;
  def.value.pages.splice(i, 0, page);
  sel.value = { kind: "page", id: page.id };
}
function addEnding() {
  const e = { id: newId("e_"), title: "Thanks!", body: "We got your response." };
  def.value.endings = [...(def.value.endings ?? []), e];
  sel.value = { kind: "ending", id: e.id };
}

// ---------- editing ----------
function replaceField(next: FormField) {
  const page = pageOf(next.id);
  if (!page) return;
  const i = page.fields.findIndex((f) => f.id === next.id);
  page.fields.splice(i, 1, next);
}
function duplicateField(id: string) {
  const page = pageOf(id);
  if (!page) return;
  const i = page.fields.findIndex((f) => f.id === id);
  const copy = cloneField(page.fields[i]!);
  page.fields.splice(i + 1, 0, copy);
  sel.value = { kind: "field", id: copy.id };
}
async function removeField(id: string) {
  const page = pageOf(id);
  const f = page?.fields.find((x) => x.id === id);
  if (!page || !f) return;
  const answers = form.value!.published && isInput(f.type);
  if (!(await confirm({ title: `Delete “${fieldLabel(f)}”?`, body: answers ? "Answers people already sent stay in your responses; new people won't see the question once you publish." : undefined, confirm: "Delete", danger: true }))) return;
  const i = page.fields.findIndex((x) => x.id === id);
  page.fields.splice(i, 1);
  const neighbor = page.fields[i] ?? page.fields[i - 1];
  sel.value = neighbor ? { kind: "field", id: neighbor.id } : { kind: "page", id: page.id };
}
function duplicatePage(id: string) {
  const i = def.value.pages.findIndex((p) => p.id === id);
  const p = def.value.pages[i]!;
  const copy: FormPage = { ...JSON.parse(JSON.stringify(p)), id: newId("p_"), fields: p.fields.map(cloneField) };
  delete copy.jumps;
  def.value.pages.splice(i + 1, 0, copy);
  sel.value = { kind: "page", id: copy.id };
}
async function removePage(id: string) {
  if (def.value.pages.length <= 1) return;
  const i = def.value.pages.findIndex((p) => p.id === id);
  const page = def.value.pages[i]!;
  if (page.fields.length && !(await confirm({ title: `Delete page ${i + 1}?`, body: `Its ${page.fields.length} question${page.fields.length > 1 ? "s" : ""} move to the ${i > 0 ? "previous" : "next"} page.`, confirm: "Delete page", danger: true }))) return;
  // Questions on a deleted page move to the page before it rather than vanishing (like cont.d).
  const target = def.value.pages[i - 1] ?? def.value.pages[i + 1]!;
  if (i > 0) target.fields.push(...page.fields);
  else target.fields.unshift(...page.fields);
  def.value.pages.splice(i, 1);
  for (const p of def.value.pages) if (p.jumps) p.jumps = p.jumps.filter((j) => j.to !== id);
  sel.value = { kind: "page", id: target.id };
}
async function removeEnding(id: string) {
  if (!(await confirm({ title: "Delete this ending?", confirm: "Delete", danger: true }))) return;
  def.value.endings = (def.value.endings ?? []).filter((e) => e.id !== id);
  if (!def.value.endings.length) delete def.value.endings;
  for (const p of def.value.pages) if (p.jumps) p.jumps = p.jumps.filter((j) => j.to !== `end:${id}`);
  sel.value = { kind: "page", id: def.value.pages[0]!.id };
}

// ---------- keyboard ----------
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (t.closest("input, textarea, select, [contenteditable], .modal")) return;
  if (sel.value.kind !== "field") return;
  if (e.key === "Delete" || e.key === "Backspace") {
    e.preventDefault();
    removeField(sel.value.id);
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
    e.preventDefault();
    duplicateField(sel.value.id);
  }
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

const isSel = (kind: Sel["kind"], id?: string) => sel.value.kind === kind && (!id || (sel.value as { id?: string }).id === id);
const pageLabel = (p: FormPage, i: number) => p.title?.trim() || `Page ${i + 1}`;
</script>

<template>
  <div v-if="form" class="builder">
    <!-- outline -->
    <aside class="b-outline" aria-label="Outline">
      <div class="b-outline-head">
        <span class="section-title">Outline</span>
        <button class="btn btn-primary btn-sm" @click="palette = true">+ Add question</button>
      </div>
      <div class="b-scroll">
        <button class="b-item b-special" :class="{ active: isSel('welcome') }" @click="sel = { kind: 'welcome' }">
          <span class="b-ico">👋</span><span class="grow">Welcome screen</span><span class="badge" :class="def.welcome?.enabled ? 'tone-green' : ''">{{ def.welcome?.enabled ? "On" : "Off" }}</span>
        </button>

        <VueDraggable v-model="def.pages" handle=".pg-handle" :animation="150" class="b-pages">
          <div v-for="(page, pi) in def.pages" :key="page.id" class="b-page">
            <div class="b-page-head" :class="{ active: isSel('page', page.id) }" @click="sel = { kind: 'page', id: page.id }">
              <span class="pg-handle" title="Drag to reorder pages" aria-hidden="true">⋮⋮</span>
              <span class="grow ellipsis">{{ pageLabel(page, pi) }}</span>
              <span v-if="page.showIf" class="badge tone-purple" title="Only shown when its rule matches">if</span>
              <span v-if="page.jumps?.length" class="badge tone-blue" title="Has jumps">↷ {{ page.jumps.length }}</span>
              <UiMenu label="Page actions">
                <button @click="duplicatePage(page.id)">Duplicate page</button>
                <button class="danger" :disabled="def.pages.length <= 1" @click="removePage(page.id)">Delete page</button>
              </UiMenu>
            </div>
            <VueDraggable v-model="page.fields" group="fields" handle=".fl-handle" :animation="150" class="b-fields" :data-empty="!page.fields.length || undefined">
              <button
                v-for="f in page.fields"
                :key="f.id"
                class="b-item"
                :class="{ active: isSel('field', f.id), layout: !isInput(f.type) }"
                @click="sel = { kind: 'field', id: f.id }"
              >
                <span class="fl-handle" aria-hidden="true">⋮⋮</span>
                <span class="b-ico">{{ FIELDS[f.type].icon }}</span>
                <span class="grow ellipsis">{{ fieldLabel(f) }}</span>
                <span v-if="f.required" class="b-req" title="Required">*</span>
                <span v-if="f.showIf" class="badge tone-purple" title="Conditional">if</span>
              </button>
            </VueDraggable>
            <div v-if="!page.fields.length" class="b-empty">Drag questions here, or <button class="btn-link" @click="sel = { kind: 'page', id: page.id }; palette = true">add one</button></div>
          </div>
        </VueDraggable>
        <button class="btn btn-ghost btn-sm b-add" @click="addPage">+ Add page</button>

        <div class="b-group">
          <div class="brow"><span class="section-title">Endings</span><button class="btn btn-ghost btn-sm" @click="addEnding">+ Add</button></div>
          <button v-for="e in def.endings ?? []" :key="e.id" class="b-item" :class="{ active: isSel('ending', e.id) }" @click="sel = { kind: 'ending', id: e.id }">
            <span class="b-ico">✓</span><span class="grow ellipsis">{{ e.title }}</span>
            <span v-if="e.showIf" class="badge tone-purple">if</span>
            <span v-if="e.redirectUrl" class="badge" title="Redirects">↗</span>
          </button>
          <p v-if="!def.endings?.length" class="muted small" style="padding: 2px 8px">Uses the confirmation message from Settings. Add endings for custom thank-you screens, redirects or quiz results.</p>
        </div>
        <div class="b-group">
          <button class="b-item" :class="{ active: isSel('variables') }" @click="sel = { kind: 'variables' }">
            <span class="b-ico">ƒ</span><span class="grow">Calculations</span><span v-if="def.variables?.length" class="badge">{{ def.variables.length }}</span>
          </button>
        </div>
      </div>
    </aside>

    <!-- canvas -->
    <section class="b-canvas" aria-label="Preview">
      <div class="b-canvas-bar">
        <span class="muted small">
          <template v-if="sel.kind === 'welcome'">Welcome screen</template>
          <template v-else-if="sel.kind === 'ending'">Ending</template>
          <template v-else>{{ selPage ? pageLabel(selPage, def.pages.indexOf(selPage)) : "" }} · click a question to edit it</template>
        </span>
        <UiSeg v-model="device" :options="[{ value: 'desktop', label: '🖥 Desktop' }, { value: 'mobile', label: '📱 Phone' }]" />
      </div>
      <div v-if="shownProblems.length" class="b-problems" role="status">
        <strong>Fix before publishing</strong>
        <ul>
          <li v-for="p in shownProblems" :key="p">{{ p }}</li>
        </ul>
        <button class="btn btn-ghost btn-sm btn-icon" aria-label="Dismiss" @click="shownProblems.forEach((p) => dismissed.add(p))">✕</button>
      </div>
      <div class="b-stage">
        <div class="b-device" :class="device" @click.self="selPage && (sel = { kind: 'page', id: selPage.id })">
          <FormRun
            :key="canvasKey"
            :form="runForm"
            mode="static"
            contained
            :view="view"
            :selected-field-id="selField?.id ?? null"
            @select-field="sel = { kind: 'field', id: $event }"
          />
        </div>
      </div>
    </section>

    <!-- properties -->
    <aside class="b-props" aria-label="Properties">
      <BuilderFieldPanel v-if="selField" :key="selField.id + selField.type" :field="selField" :def="def" :reviewable="form.settings.reviewable" @replace="replaceField" @duplicate="duplicateField(selField.id)" @remove="removeField(selField.id)" />
      <BuilderPagePanel
        v-else-if="sel.kind === 'page' && selPage"
        :key="selPage.id"
        :page="selPage"
        :def="def"
        :index="def.pages.indexOf(selPage)"
        @duplicate="duplicatePage(selPage.id)"
        @remove="removePage(selPage.id)"
      />
      <BuilderEndingPanel v-else-if="selEnding" :key="selEnding.id" :ending="selEnding" :def="def" @remove="removeEnding(selEnding.id)" />
      <BuilderWelcomePanel v-else-if="sel.kind === 'welcome'" :def="def" />
      <BuilderVariablesPanel v-else-if="sel.kind === 'variables'" :def="def" />
    </aside>

    <UiModal v-model:open="palette" title="Add a question" :width="720">
      <div class="palette">
        <div v-for="g in groups" :key="g.group" class="palette-group">
          <div class="section-title">{{ g.group }}</div>
          <div class="palette-grid">
            <button v-for="t in g.items" :key="t.type" class="palette-item" @click="addField(t.type)">
              <span class="b-ico">{{ t.icon }}</span>
              <span class="stack" style="gap: 0; min-width: 0">
                <strong>{{ t.label }}</strong>
                <span class="muted small ellipsis">{{ t.hint }}</span>
              </span>
            </button>
          </div>
        </div>
      </div>
    </UiModal>
  </div>
</template>

<style>
.builder {
  display: grid;
  grid-template-columns: 272px minmax(0, 1fr) 340px;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.b-outline,
.b-props {
  background: var(--surface);
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.b-outline {
  border-right: 1px solid var(--border);
}
.b-props {
  border-left: 1px solid var(--border);
  overflow-y: auto;
}
.b-outline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
}
.b-scroll {
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
}
.b-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: none;
  border-radius: 8px;
  padding: 6px 8px;
  text-align: left;
  font-size: 13px;
  cursor: pointer;
  color: var(--text);
  min-height: 34px;
}
.b-item:hover {
  background: var(--surface-2);
}
.b-item.active,
.b-page-head.active {
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}
.b-item.layout {
  color: var(--text-2);
}
.b-ico {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  background: var(--surface-3);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
  color: var(--text-2);
}
.b-req {
  color: var(--accent);
  font-weight: 700;
}
.b-pages {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 6px;
}
.b-page {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 4px;
  background: var(--surface);
}
.b-page-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 4px 4px 6px;
  border-radius: 7px;
  border: 1px solid transparent;
  font-weight: 650;
  font-size: 12px;
  cursor: pointer;
}
.b-page-head:hover {
  background: var(--surface-2);
}
.pg-handle,
.fl-handle {
  cursor: grab;
  color: var(--muted);
  font-size: 10px;
  letter-spacing: -2px;
  user-select: none;
  opacity: 0.6;
}
.b-item:hover .fl-handle {
  opacity: 1;
}
.b-fields {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-height: 8px;
}
.b-fields[data-empty] {
  min-height: 28px;
}
.b-empty {
  font-size: 12px;
  color: var(--muted);
  padding: 2px 8px 6px;
}
.btn-link {
  border: 0;
  background: none;
  color: var(--accent);
  cursor: pointer;
  padding: 0;
  font: inherit;
  text-decoration: underline;
}
.b-add {
  align-self: flex-start;
}
.b-group {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.b-group .brow {
  padding: 0 4px 4px 8px;
}
.b-special {
  border-color: var(--border);
}
.sortable-ghost {
  opacity: 0.35;
}
.b-problems {
  position: relative;
  margin: 10px 14px 0;
  padding: 10px 40px 10px 14px;
  border-radius: 10px;
  background: #fff7e0;
  border: 1px solid #f3d27a;
  font-size: 13px;
}
.b-problems ul {
  margin: 4px 0 0;
  padding-left: 18px;
}
.b-problems > button {
  position: absolute;
  top: 6px;
  right: 6px;
}
.palette {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.palette-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 6px;
  margin-top: 6px;
}
.palette-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--surface);
  cursor: pointer;
  text-align: left;
  font-size: 13px;
}
.palette-item:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}
@media (max-width: 1100px) {
  .builder {
    grid-template-columns: 240px minmax(0, 1fr) 300px;
  }
}
@media (max-width: 860px) {
  .builder {
    grid-template-columns: 1fr;
    height: auto;
  }
  .form-admin.full-bleed .fa-body {
    height: auto !important;
    display: block !important;
  }
  .b-canvas {
    height: 70vh;
  }
}
</style>
