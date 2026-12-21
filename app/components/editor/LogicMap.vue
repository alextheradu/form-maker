<script setup lang="ts">
// The path through the form as a graph. Drag from a page's handle to where some people should go
// next, then say who. Solid lines are the usual order; blue ones only apply when their rule holds.
import { Background, Controls, Handle, MarkerType, Position, VueFlow, type Connection, type Edge, type Node } from "@xyflow/vue";
import "@xyflow/vue/style.css";
import type { Jump } from "#shared/forms/types";

const open = defineModel<boolean>("open", { default: false });
const editor = useEditor();
const { def } = editor;
const picked = ref<{ page: string; jump: number } | null>(null);
watch(open, () => (picked.value = null));

const STEP = 280;
const endings = computed(() => def.value.endings ?? []);
const lastX = computed(() => def.value.pages.length * STEP);
const nodes = computed<Node[]>(() => [
  ...def.value.pages.map((p, i) => ({
    id: p.id,
    type: "screen",
    position: { x: i * STEP, y: 0 },
    data: { icon: p.kind === "review" ? "i-lucide-list-checks" : "i-lucide-file-text", title: pageName(def.value, p.id), lines: p.fields.slice(0, 4).map(fieldLabel), more: Math.max(0, p.fields.length - 4), conditional: !!p.showIf, first: i === 0, last: false },
  })),
  ...(endings.value.length ? endings.value : [{ id: "submit", title: "Submit" }]).map((e, i, all) => ({
    id: e.id === "submit" ? "submit" : `end:${e.id}`,
    type: "screen",
    position: { x: lastX.value, y: (i - (all.length - 1) / 2) * 110 },
    data: { icon: "i-lucide-flag", title: plain(e.title), lines: [], more: 0, conditional: "showIf" in e && !!e.showIf, first: false, last: true },
  })),
]);

const edges = computed<Edge[]>(() => {
  const out: Edge[] = [];
  def.value.pages.forEach((p, i) => {
    const jumps = p.jumps ?? [];
    jumps.forEach((j, n) => {
      const on = picked.value?.page === p.id && picked.value.jump === n;
      const label = j.conditions.length ? describeRule(def.value, j) : "Always";
      out.push({
        id: `${p.id}:${n}`,
        source: p.id,
        target: j.to,
        sourceHandle: "jump",
        label: label.length > 42 ? `${label.slice(0, 42)}…` : label,
        markerEnd: { type: MarkerType.ArrowClosed, color: "var(--ui-primary)" },
        style: { stroke: "var(--ui-primary)", strokeWidth: on ? 2.5 : 1.5 },
        labelStyle: { fill: "var(--ui-text)", fontSize: "11px" },
        labelBgStyle: { fill: "var(--ui-bg)" },
        data: { page: p.id, jump: n },
        zIndex: 2,
      });
    });
    // An unconditional jump replaces the usual next step.
    if (jumps.some((j) => !j.conditions.length)) return;
    const next = def.value.pages[i + 1];
    const targets = next ? [next.id] : endings.value.length ? endings.value.map((e) => `end:${e.id}`) : ["submit"];
    for (const t of targets) out.push({ id: `${p.id}>${t}`, source: p.id, target: t, sourceHandle: "next", selectable: false, style: { stroke: "var(--ui-border-accented)", strokeWidth: 1.5 }, markerEnd: { type: MarkerType.ArrowClosed, color: "var(--ui-border-accented)" } });
  });
  return out;
});

const order = (id: string) => def.value.pages.findIndex((p) => p.id === id);
const goesForward = (c: Connection | Edge) => c.target.startsWith("end:") || c.target === "submit" || order(c.target) > order(c.source);
function connect(c: Connection) {
  const page = def.value.pages.find((p) => p.id === c.source);
  if (!page) return;
  if (!goesForward(c)) return notifyError("Logic can only go forward");
  (page.jumps ??= []).push({ match: "all", conditions: [], to: c.target });
  picked.value = { page: page.id, jump: page.jumps.length - 1 };
}

const pickedPage = computed(() => def.value.pages.find((p) => p.id === picked.value?.page));
const pickedJump = computed(() => pickedPage.value?.jumps?.[picked.value!.jump]);
const sources = computed(() => (picked.value ? ruleSources(def.value, { pageId: picked.value.page, includePage: true }) : []));
const targets = computed(() => [
  ...def.value.pages.slice(order(picked.value?.page ?? "") + 1).map((p) => ({ label: pageName(def.value, p.id), value: p.id })),
  ...(endings.value.length ? endings.value.map((e) => ({ label: plain(e.title), value: `end:${e.id}` })) : [{ label: "Submit", value: "submit" }]),
]);
function patchJump(patch: Partial<Jump>) {
  Object.assign(pickedJump.value!, patch);
}
function removeJump() {
  const p = pickedPage.value!;
  p.jumps!.splice(picked.value!.jump, 1);
  if (!p.jumps!.length) delete p.jumps;
  picked.value = null;
}
function pick(edge: Edge) {
  if (edge.data) picked.value = edge.data as { page: string; jump: number };
}
function onNode(id: string) {
  if (id === "submit") return;
  editor.show(id.startsWith("end:") ? { kind: "ending", id: id.slice(4) } : { kind: "page", id });
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" fullscreen title="Logic" description="Drag from the blue dot under a page to send some people somewhere else." :ui="{ body: 'p-0 sm:p-0 relative' }">
    <template #body>
      <VueFlow class="logic-map" :nodes="nodes" :edges="edges" fit-view :fit-view-options="{ maxZoom: 1, padding: 0.2 }" :min-zoom="0.2" :delete-key-code="null" :is-valid-connection="goesForward" @connect="connect" @edge-click="({ edge }) => pick(edge)" @node-click="picked = null" @node-double-click="({ node }) => onNode(node.id)" @pane-click="picked = null">
        <Background :gap="20" />
        <Controls :show-interactive="false" />
        <template #node-screen="{ data }">
          <div class="w-52 rounded-lg border border-default bg-default text-left shadow-xs">
            <Handle v-if="!data.first" type="target" :position="Position.Left" />
            <div class="flex items-center gap-2 px-3 py-2 text-xs font-medium text-highlighted">
              <UIcon :name="data.icon" class="size-3.5 text-muted" /><span class="truncate">{{ data.title }}</span>
              <UIcon v-if="data.conditional" name="i-lucide-split" class="ml-auto size-3.5 text-muted" title="Only shown to some people" />
            </div>
            <ul v-if="(data.lines as string[]).length" class="grid gap-1 border-t border-default px-3 py-2 text-[11px] text-muted">
              <li v-for="(l, i) in data.lines as string[]" :key="i" class="truncate">{{ l }}</li>
              <li v-if="data.more">and {{ data.more }} more</li>
            </ul>
            <template v-if="!data.last">
              <Handle id="next" type="source" :position="Position.Right" :connectable="false" />
              <Handle id="jump" type="source" :position="Position.Bottom" class="logic-jump" />
            </template>
          </div>
        </template>
      </VueFlow>
      <aside v-if="picked && pickedJump" class="scroll-area absolute inset-y-4 right-4 w-80 rounded-lg border border-default bg-default shadow-lg">
        <header class="flex items-center justify-between border-b border-default py-2 pl-4 pr-2">
          <h3 class="text-sm font-medium">After {{ pageName(def, picked.page) }}</h3>
          <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Close" @click="picked = null" />
        </header>
        <div class="grid gap-4 p-4">
          <EditorRuleEditor :model-value="pickedJump" :sources="sources" @update:model-value="patchJump({ conditions: $event?.conditions ?? [], match: $event?.match ?? 'all' })" />
          <p v-if="!pickedJump.conditions.length" class="text-xs text-muted">Without a condition, everyone goes this way.</p>
          <UFormField label="Go to"><USelect :model-value="pickedJump.to" :items="targets" @update:model-value="patchJump({ to: $event })" /></UFormField>
          <UButton color="error" variant="ghost" size="sm" icon="i-lucide-trash-2" label="Delete" class="justify-self-start" @click="removeJump" />
        </div>
      </aside>
    </template>
  </UModal>
</template>

<style>
.logic-map {
  height: 100%;
  background: var(--ui-bg-muted);
}
.logic-map .logic-jump {
  width: 11px;
  height: 11px;
  background: var(--ui-primary);
  border: 2px solid var(--ui-bg);
}
.logic-map .vue-flow__handle:not(.logic-jump) {
  opacity: 0.4;
}
</style>
