<script setup lang="ts">
// The form as people will see it, editable in place. Drag fields in from the palette or around the
// page: a horizontal line means a new row, a vertical one means side by side.
import { DEFAULT_LABELS, type FormField } from "#shared/forms/types";
import { FIELDS } from "#shared/forms/fields";
import { makeEnv, paymentAmount } from "#shared/forms/logic";
import { toMinor } from "#shared/forms/money";
import { canDropBeside, toRows, toSections, type Drop } from "#shared/forms/rows";
import { renderMarkdown } from "#shared/forms/markdown";
import { RUN, type RunCtx } from "~/components/form/context";
import FormTheme from "~/components/form/Theme.vue";
import FormHeader from "~/components/form/Header.vue";
import EndingView from "~/components/form/Ending.vue";

const editor = useEditor();
const { form, def, page, ending, screen } = editor;
const theme = computed(() => form.value.theme);
const split = computed(() => theme.value.layout.mode === "split");
const labels = computed(() => ({ ...DEFAULT_LABELS, ...form.value.settings.labels }));
provide(RUN, reactive({ slug: computed(() => form.value.slug), preview: true, static: true, labels, keyed: false, files: new Map(), headers: () => ({}), answers: () => ({}), url: {}, due: (f: FormField) => toMinor(paymentAmount(f, makeEnv(def.value, {}, { signedIn: false, hca: {} })), f.payment?.currency ?? "usd") }) as unknown as RunCtx);

const pageIndex = computed(() => def.value.pages.findIndex((p) => p.id === page.value?.id));
const isLastPage = computed(() => pageIndex.value === def.value.pages.length - 1);
const showsTitle = computed(() => pageIndex.value === 0 && !def.value.welcome?.enabled);
const shown = computed(() => (page.value?.fields ?? []).filter((f) => f.type !== "hidden"));
const hidden = computed(() => (page.value?.fields ?? []).filter((f) => f.type === "hidden"));
const inSection = computed(() => new Set(toSections(shown.value).flatMap((g) => (g.section ? g.fields.map((f) => f.id) : []))));
const rowStarts = computed(() => new Map(toRows(shown.value).map((r, i) => [r[0]!.id, i])));

const buttonLabel = computed({
  get: () => (isLastPage.value ? labels.value.submit : (page.value?.nextLabel ?? labels.value.next)),
  set: (v) => {
    if (isLastPage.value) form.value.settings.labels = { ...form.value.settings.labels, submit: v || DEFAULT_LABELS.submit };
    else page.value!.nextLabel = v || undefined;
  },
});
const panelImage = computed(() => (screen.value.kind === "cover" ? def.value.welcome?.image : screen.value.kind === "ending" ? ending.value?.image : page.value?.image) ?? null);
const endingView = computed(() => ending.value && { title: ending.value.title, html: renderMarkdown(ending.value.body), image: ending.value.image ?? null, buttonLabel: ending.value.buttonLabel ?? null, buttonUrl: ending.value.buttonUrl ?? null, score: ending.value.showScore ? { score: 0, max: 0 } : null, pdf: ending.value.showPdf });

// ---------- dropping ----------
const grid = useTemplateRef("grid");
const drop = ref<{ at: Drop; line: Record<string, string> } | null>(null);

function findDrop(e: DragEvent): typeof drop.value {
  const field = editor.dragging.value!.field;
  const box = grid.value!.getBoundingClientRect();
  const rows = toRows(shown.value).map((r) => {
    const blocks = r.map((f) => ({ id: f.id, rect: grid.value!.querySelector(`[data-block="${f.id}"]`)!.getBoundingClientRect() }));
    return { blocks, top: Math.min(...blocks.map((b) => b.rect.top)), bottom: Math.max(...blocks.map((b) => b.rect.bottom)) };
  });
  const px = (n: number) => `${Math.round(n)}px`;
  const across = (row: number, y: number) => ({ at: { row }, line: { left: "0", right: "0", top: px(y - box.top - 1), height: "3px" } });
  if (!rows.length) return across(0, box.top + 4);

  const i = rows.findIndex((r) => e.clientY <= r.bottom);
  if (i === -1) return across(rows.length, rows.at(-1)!.bottom + 12);
  const row = rows[i]!;
  const target = row.blocks.find((b) => e.clientX >= b.rect.left - 10 && e.clientX <= b.rect.right + 10);
  if (target && e.clientY >= row.top && target.id !== field.id && canDropBeside(shown.value, field, target.id)) {
    const along = (e.clientX - target.rect.left) / target.rect.width;
    const side = along < 0.28 ? "left" : along > 0.72 ? "right" : null;
    if (side) return { at: { beside: target.id, side }, line: { left: px((side === "left" ? target.rect.left - 9 : target.rect.right + 7) - box.left), top: px(row.top - box.top), height: px(row.bottom - row.top), width: "3px" } };
  }
  return e.clientY < (row.top + row.bottom) / 2 ? across(i, row.top - 14) : across(i + 1, row.bottom + 12);
}
function onDragOver(e: DragEvent) {
  if (!editor.dragging.value || !page.value || page.value.kind === "review") return;
  e.preventDefault();
  drop.value = findDrop(e);
}
function onDrop(e: DragEvent) {
  const dragged = editor.dragging.value;
  if (!dragged || !drop.value) return;
  e.preventDefault();
  if ("item" in dragged) editor.addField(dragged.field, drop.value.at);
  else editor.placeField(dragged.field.id, drop.value.at);
  editor.dragging.value = null;
  drop.value = null;
}
watch(editor.dragging, (v) => !v && (drop.value = null));

const add = (item: PaletteItem, row?: number) => editor.addField(makeField(item) as FormField, row === undefined ? { row: toRows(shown.value).length } : { row });
const addOpen = ref(false);
defineExpose({ openAdd: () => (addOpen.value = page.value?.kind !== "review" && !!page.value) });
</script>

<template>
  <div class="h-full p-4" @dragover="onDragOver" @drop="onDrop" @dragleave.self="drop = null">
    <div class="canvas h-full overflow-hidden rounded-lg border border-default bg-default" @click="editor.selectedId.value = null">
      <FormTheme :theme="theme" :title="form.title" contained :panel-image="panelImage">
        <section v-if="screen.kind === 'cover' && def.welcome" class="fw-welcome">
          <img v-if="def.welcome.image && !split" class="fw-welcome-image" :src="def.welcome.image" alt="" />
          <InlineText tag="h1" class="fw-welcome-title" plain :model-value="def.welcome.title ?? form.title" placeholder="Title" @update:model-value="def.welcome.title = $event" />
          <InlineText class="fw-welcome-body" multiline :model-value="def.welcome.body ?? form.description ?? ''" placeholder="Say what this form is for" @update:model-value="def.welcome.body = $event" />
          <div class="fw-nav"><span class="fw-btn fw-btn-primary"><InlineText tag="span" plain :model-value="def.welcome.buttonLabel ?? labels.start" placeholder="Start" @update:model-value="def.welcome.buttonLabel = $event" /></span></div>
        </section>

        <EndingView v-else-if="screen.kind === 'ending' && ending && endingView" :key="ending.id" :ending="endingView" :hide-image="split">
          <template #title><InlineText tag="h1" class="fw-ending-title" plain :model-value="ending.title" placeholder="Title" @update:model-value="ending.title = $event" /></template>
          <template #body><InlineText class="fw-ending-body" multiline :model-value="ending.body" placeholder="Add a message" @update:model-value="ending.body = $event" /></template>
          <p v-if="ending.redirectUrl" class="fw-help">Then goes to {{ ending.redirectUrl }}</p>
        </EndingView>

        <section v-else-if="page" :key="page.id" class="fw-page">
          <FormHeader v-if="showsTitle">
            <InlineText tag="h1" class="fw-title" plain :model-value="form.title" placeholder="Form title" @update:model-value="form.title = $event" />
            <InlineText class="fw-description" multiline :model-value="form.description ?? ''" placeholder="Description (optional)" @update:model-value="form.description = $event" />
          </FormHeader>
          <img v-if="page.image && !split" class="fw-page-image" :src="page.image" alt="" />
          <div class="fw-page-head" :class="{ 'canvas-ghost': !page.title && !page.description }">
            <InlineText tag="h2" class="fw-page-title" plain :model-value="page.title" placeholder="Page title (optional)" @update:model-value="page.title = $event || undefined" />
            <InlineText v-if="page.title || page.description" class="fw-page-desc" multiline :model-value="page.description" placeholder="Description (optional)" @update:model-value="page.description = $event || undefined" />
          </div>

          <div v-if="page.kind === 'review'" class="canvas-review">
            <div v-for="n in 3" :key="n"><span /><span /></div>
            <p>Every answer is listed here, with a link to change it.</p>
          </div>
          <template v-else>
            <div ref="grid" class="fw-fields relative">
              <template v-for="f in shown" :key="f.id">
                <EditorInsert v-if="rowStarts.has(f.id)" @pick="add($event, rowStarts.get(f.id))" />
                <EditorBlock :field="f" :in-section="inSection.has(f.id)" />
              </template>
              <div v-if="drop" class="canvas-drop" :style="drop.line" />
              <p v-if="!shown.length" class="canvas-hint">Drag a field here, or click one on the left</p>
            </div>
            <EditorAddMenu v-model:open="addOpen" @pick="add($event)">
              <button type="button" class="canvas-add" @click.stop><UIcon name="i-lucide-plus" />Add field</button>
            </EditorAddMenu>
          </template>

          <div class="fw-nav">
            <span v-if="pageIndex > 0 && form.settings.allowBack" class="fw-btn fw-btn-secondary">{{ labels.back }}</span>
            <span class="fw-btn fw-btn-primary"><InlineText tag="span" plain :model-value="buttonLabel" placeholder="Next" @update:model-value="buttonLabel = $event" /></span>
          </div>

          <div v-if="hidden.length" class="canvas-hidden">
            <button v-for="f in hidden" :key="f.id" type="button" :class="{ on: editor.selectedId.value === f.id }" @click.stop="editor.selectedId.value = f.id"><UIcon :name="FIELDS.hidden.icon" />{{ f.label }}</button>
          </div>
        </section>
      </FormTheme>
    </div>
  </div>
</template>
