<script setup lang="ts">
// Picks a record from Airtable or a response to another form. The server does the searching.
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from "reka-ui";
import type { FormField, PickValue } from "#shared/forms/types";
import { RUN } from "../context";

type Choice = { id: string; label: string; detail?: string };
const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [PickValue | null]; picked: [] }>();
const run = inject(RUN)!;
const max = computed(() => props.field.max ?? 1);
const multi = computed(() => max.value > 1);
const items = computed(() => (props.modelValue as PickValue | null)?.items ?? []);
const choices = ref<Choice[]>([]);
const status = ref<"idle" | "loading" | "error">("idle");
const message = ref("");
const search = ref("");
const open = ref(false);

let asked = 0;
async function load(q: string) {
  if (run.static) return;
  const mine = ++asked;
  status.value = "loading";
  try {
    const res = await $fetch<{ choices: Choice[] }>(`/api/f/${run.slug}/records/${props.field.id}`, { query: { q: q || undefined, preview: run.preview ? 1 : undefined } });
    if (mine !== asked) return;
    choices.value = res.choices;
    status.value = "idle";
  } catch (e) {
    if (mine !== asked) return;
    status.value = "error";
    message.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? "Couldn't load the list";
  }
}
const loadSoon = debounce(load, 250);
watch(open, (v) => v && load(""));
watch(search, (q) => open.value && loadSoon(q === items.value[0]?.label ? "" : q));

const model = computed({
  get: () => (multi.value ? items.value.map((i) => i.id) : (items.value[0]?.id ?? "")),
  set: (v) => {
    const ids = [v].flat().filter(Boolean).slice(0, max.value) as string[];
    const known = new Map([...choices.value, ...items.value].map((c) => [c.id, c.label]));
    emit("update:modelValue", ids.length ? { items: ids.map((id) => ({ id, label: known.get(id) ?? "" })) } : null);
    if (!multi.value) emit("picked");
  },
});
const host = ref<HTMLElement | null>(null);
const root = shallowRef<HTMLElement | null>(null);
onMounted(() => (root.value = host.value?.closest<HTMLElement>(".fw-root") ?? null));
</script>

<template>
  <div ref="host" class="fw-combo">
    <ComboboxRoot v-model="model" v-model:open="open" :multiple="multi" :disabled="disabled || run.static" open-on-click ignore-filter :reset-search-term-on-select="!multi">
      <ComboboxAnchor class="fw-input fw-combo-box">
        <template v-if="multi">
          <span v-for="i in items" :key="i.id" class="fw-tag">{{ i.label }}<button v-if="!disabled" type="button" :aria-label="`Remove ${i.label}`" @click.stop="model = items.filter((x) => x.id !== i.id).map((x) => x.id)"><UIcon name="i-lucide-x" /></button></span>
        </template>
        <ComboboxInput :id="inputId" v-model="search" class="fw-combo-input" :display-value="() => (multi ? '' : (items[0]?.label ?? ''))" :placeholder="multi && items.length ? '' : field.placeholder || run.labels.choose" :aria-invalid="invalid" :aria-describedby="describedBy" autocomplete="off" />
        <button v-if="!multi && items.length && !disabled" type="button" class="fw-combo-clear" aria-label="Clear" @click.stop="emit('update:modelValue', null)"><UIcon name="i-lucide-x" /></button>
        <ComboboxTrigger class="fw-combo-trigger" aria-label="Show options"><UIcon :name="status === 'loading' && open ? 'i-lucide-loader-circle' : 'i-lucide-chevron-down'" :class="{ 'fw-spinning': status === 'loading' && open }" /></ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal v-if="root" :to="root">
        <ComboboxContent class="fw-popup" position="popper" :side-offset="4" :collision-padding="8">
          <ComboboxViewport class="fw-popup-list">
            <p v-if="status === 'error'" class="fw-popup-empty">{{ message }}</p>
            <p v-else-if="!choices.length" class="fw-popup-empty">{{ status === "loading" ? "Loading" : "No matches" }}</p>
            <ComboboxItem v-for="c in choices" v-else :key="c.id" :value="c.id" class="fw-popup-item">
              <span>{{ c.label }}<small v-if="c.detail">{{ c.detail }}</small></span>
              <UIcon v-if="items.some((i) => i.id === c.id)" name="i-lucide-check" />
            </ComboboxItem>
          </ComboboxViewport>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>
