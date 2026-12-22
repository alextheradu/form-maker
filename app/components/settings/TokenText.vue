<script setup lang="ts">
// Text with fill-ins. Typing { opens a menu of them at the cursor.
import type { MessageToken } from "#shared/forms/messages";

const props = defineProps<{ tokens: MessageToken[]; label: string; rows?: number; line?: boolean }>();
const model = defineModel<string>({ required: true });
const root = useTemplateRef("root");
const listId = useId();
const field = () => root.value!.querySelector<HTMLTextAreaElement | HTMLInputElement>("textarea, input")!;

const menu = ref<{ from: number; query: string; left: number; top: number } | null>(null);
const active = ref(0);
const matches = computed(() => {
  const q = menu.value?.query.toLowerCase() ?? "";
  return props.tokens.filter((t) => !q || `${t.token} ${t.label}`.toLowerCase().includes(q));
});
const opened = computed(() => !!menu.value && matches.value.length > 0);

/** Where the character at `index` is drawn, found by laying the same text out in a hidden copy. */
function placeOf(el: HTMLTextAreaElement | HTMLInputElement, index: number) {
  const css = getComputedStyle(el);
  const copy = document.createElement("div");
  for (const p of ["font", "letterSpacing", "lineHeight", "padding", "border", "boxSizing", "textTransform", "tabSize"] as const) copy.style[p] = css[p];
  Object.assign(copy.style, { position: "absolute", visibility: "hidden", top: "0", left: "0", width: `${el.offsetWidth}px`, whiteSpace: props.line ? "pre" : "pre-wrap", overflowWrap: "break-word" });
  copy.textContent = el.value.slice(0, index);
  const mark = copy.appendChild(document.createElement("span"));
  mark.textContent = "{";
  el.parentElement!.append(copy);
  const at = { left: mark.offsetLeft - el.scrollLeft, top: mark.offsetTop + mark.offsetHeight - el.scrollTop };
  copy.remove();
  return at;
}
function look() {
  const el = field();
  const end = el.selectionStart ?? 0;
  const typed = el.selectionEnd === end ? /\{([\w.]*)$/.exec(el.value.slice(0, end)) : null;
  if (!typed) return void (menu.value = null);
  if (menu.value?.query !== typed[1]) active.value = 0;
  const at = placeOf(el, typed.index);
  menu.value = { from: typed.index, query: typed[1]!, left: Math.max(0, Math.min(at.left, el.offsetWidth - 320)), top: at.top + 6 };
}
watch(opened, async (is) => {
  if (!is) return;
  await nextTick();
  root.value?.querySelector("[role=listbox]")?.scrollIntoView({ block: "nearest" });
});
async function insert(t: MessageToken) {
  const el = field();
  const from = menu.value?.from ?? el.selectionStart ?? model.value.length;
  // Swallows what's left of a fill-in that's being changed.
  const rest = el.value.slice(menu.value ? (el.selectionStart ?? from) : from).replace(menu.value ? /^[\w.]*\}/ : /^/, "");
  model.value = el.value.slice(0, from) + t.token + rest;
  menu.value = null;
  await nextTick();
  el.focus();
  el.setSelectionRange(from + t.token.length, from + t.token.length);
}
function onKey(e: KeyboardEvent) {
  if (!opened.value) return;
  const n = matches.value.length;
  if (e.key === "ArrowDown") active.value = (active.value + 1) % n;
  else if (e.key === "ArrowUp") active.value = (active.value - 1 + n) % n;
  else if (e.key === "Enter" || e.key === "Tab") insert(matches.value[active.value]!);
  else if (e.key === "Escape") menu.value = null;
  else return;
  e.preventDefault();
  e.stopPropagation();
  nextTick(() => root.value?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" }));
}
const MOVES = ["ArrowLeft", "ArrowRight", "Home", "End"];
const aria = computed(() => ({ "aria-label": props.label, "aria-autocomplete": "list" as const, "aria-expanded": opened.value, "aria-controls": listId, "aria-activedescendant": opened.value ? `${listId}-${active.value}` : undefined }));
</script>

<template>
  <div ref="root" class="relative" @keydown.capture="onKey" @keyup="MOVES.includes($event.key) && look()" @focusout="menu = null">
    <UInput v-if="line" v-model="model" role="combobox" v-bind="aria" @input="look" @click="look" />
    <UTextarea v-else v-model="model" role="combobox" autoresize :rows="rows ?? 3" v-bind="aria" @input="look" @click="look" />
    <ul v-if="opened" :id="listId" role="listbox" aria-label="Fill-ins" class="absolute z-20 max-h-64 w-80 max-w-full overflow-y-auto rounded-md bg-default p-1 shadow-lg ring ring-default" :style="{ left: `${menu!.left}px`, top: `${menu!.top}px` }">
      <li v-for="(t, i) in matches" :id="`${listId}-${i}`" :key="t.token" role="option" :aria-selected="i === active" class="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm" :class="i === active && 'bg-elevated'" @mousemove="($event.movementX || $event.movementY) && (active = i)" @mousedown.prevent="insert(t)">
        <span class="min-w-0 flex-1"><span class="block truncate">{{ t.label }}</span><span v-if="t.help" class="block truncate text-xs text-muted">{{ t.help }}</span></span>
        <code class="max-w-32 shrink-0 truncate text-xs text-muted">{{ t.token }}</code>
      </li>
    </ul>
  </div>
</template>
