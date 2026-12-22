<script setup lang="ts">
import QRCode from "qrcode";
import { allFields, SLUG } from "#shared/forms/logic";
import { isInput } from "#shared/forms/fields";

const admin = useFormAdmin();
const { form, data, can } = admin;
const url = computed(() => data.value!.url);
const base = computed(() => url.value.replace(/\/f\/[^/]+$/, ""));

// ---------- link ----------
const editingSlug = ref(false);
const slug = ref(form.value!.slug);
async function saveSlug() {
  const next = slug.value.trim().toLowerCase();
  if (next !== form.value!.slug) {
    if (!SLUG.test(next)) return notifyError("Links can use lowercase letters, numbers and dashes");
    try {
      await admin.changeSlug(next);
      notifySuccess("Link changed. The old one no longer works.");
    } catch {
      return;
    }
  }
  editingSlug.value = false;
}
const qr = ref("");
watch(url, async (u) => import.meta.client && (qr.value = await QRCode.toDataURL(u, { width: 720, margin: 1 })), { immediate: true });

// ---------- embeds ----------
type Kind = "inline" | "popup" | "slider" | "iframe";
const KINDS: { value: Kind; label: string; text: string }[] = [
  { value: "inline", label: "In the page", text: "Grows to fit the form" },
  { value: "popup", label: "Popup", text: "Opens over the page from a button" },
  { value: "slider", label: "Side panel", text: "Slides in from the right" },
  { value: "iframe", label: "Iframe", text: "No script, fixed height" },
];
const kind = ref<Kind>("inline");
const height = ref<number | undefined>(640);
const button = ref("Open form");
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const code = computed(() => {
  const s = form.value!.slug;
  const script = `<script src="${base.value}/embed.js" async><\/script>`;
  if (kind.value === "inline") return `<div data-formwork="${s}" data-height="${height.value ?? 640}"></div>\n${script}`;
  if (kind.value === "iframe") return `<iframe src="${base.value}/embed/${s}" width="100%" height="${height.value ?? 640}" style="border:0" title="${attr(form.value!.title)}" loading="lazy"></iframe>`;
  return `<button data-formwork-${kind.value}="${s}">${attr(button.value)}</button>\n${script}`;
});

// ---------- prefilled link ----------
const SKIP = ["password", "social", "submission_picker", "record_picker", "schedule", "payment", "file", "signature", "audio", "matrix", "ranking", "availability", "address", "table", "location", "date_range"];
const fields = computed(() => allFields(form.value!.definition).filter((f) => isInput(f.type) && f.ref && !SKIP.includes(f.type)));
const values = ref<Record<string, string>>({});
const prefilled = computed(() => {
  const q = new URLSearchParams();
  for (const f of fields.value) if (values.value[f.id]) q.set(f.prefill?.source === "url" ? f.prefill.value : f.ref!, values.value[f.id]!);
  return q.size ? `${url.value}?${q}` : url.value;
});
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto max-w-3xl px-6 py-8">
      <UAlert v-if="!form!.published" color="warning" variant="subtle" icon="i-lucide-circle-alert" title="This form isn't published yet" description="The link starts working once you publish." class="mb-6" />
      <UAlert v-else-if="form!.status !== 'open'" color="neutral" variant="subtle" icon="i-lucide-lock" title="This form is closed" description="People who open the link see your closed message." class="mb-6" />

      <SettingsGroup title="Link">
        <div class="flex gap-6">
          <div class="grid min-w-0 flex-1 content-start gap-3">
            <form v-if="editingSlug" class="flex flex-wrap gap-2" @submit.prevent="saveSlug">
              <label class="flex min-w-0 flex-1 items-center rounded-md max-sm:basis-full bg-default pl-2.5 text-sm ring ring-accented ring-inset focus-within:ring-2 focus-within:ring-primary">
                <span class="max-w-[70%] shrink-0 truncate text-muted">{{ base.replace(/^https?:\/\//, "") }}/f/</span>
                <UInput v-model="slug" variant="none" autofocus aria-label="Link name" class="min-w-0 flex-1" :ui="{ base: 'pl-0' }" />
              </label>
              <UButton type="submit" label="Save" />
              <UButton color="neutral" variant="ghost" label="Cancel" @click="((editingSlug = false), (slug = form!.slug))" />
            </form>
            <div v-else class="flex gap-2">
              <UInput :model-value="url" readonly class="flex-1" aria-label="Form link" @focus="($event.target as HTMLInputElement).select()" />
              <UButton icon="i-lucide-copy" label="Copy" @click="copyText(url, 'Link copied')" />
            </div>
            <div class="flex gap-1.5">
              <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-external-link" label="Open" :to="url" target="_blank" />
              <UButton v-if="can('editor') && !editingSlug" size="sm" color="neutral" variant="ghost" icon="i-lucide-pencil" label="Customize" @click="editingSlug = true" />
              <UButton size="sm" color="neutral" variant="ghost" icon="i-lucide-download" label="QR code" :to="qr" external :download="`${form!.slug}.png`" />
            </div>
          </div>
          <img v-if="qr" :src="qr" alt="QR code for the form link" class="size-28 rounded border border-default max-sm:hidden" />
        </div>
      </SettingsGroup>

      <SettingsGroup title="Embed">
        <URadioGroup v-model="kind" variant="table" size="sm" orientation="horizontal" indicator="hidden" :items="KINDS.map((k) => ({ label: k.label, description: k.text, value: k.value }))" :ui="{ fieldset: 'grid grid-cols-2 sm:grid-cols-4', item: 'p-3' }" />
        <UFormField v-if="kind === 'inline' || kind === 'iframe'" label="Height" class="w-32"><PanelNum v-model="height" :min="200" :max="4000" suffix="px" /></UFormField>
        <UFormField v-else label="Button text" class="max-w-xs"><UInput v-model="button" /></UFormField>
        <div class="relative">
          <pre class="overflow-x-auto rounded-md bg-elevated/70 p-4 pr-24 text-xs leading-relaxed">{{ code }}</pre>
          <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-copy" label="Copy" class="absolute right-2.5 top-2.5" @click="copyText(code, 'Code copied')" />
        </div>
      </SettingsGroup>

      <SettingsGroup v-if="fields.length" title="Prefilled link" description="Fill in some answers ahead of time.">
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField v-for="f in fields.slice(0, 12)" :key="f.id" :label="plain(f.label)">
            <USelect v-if="f.options?.length" :model-value="values[f.id] || undefined" :items="f.options.map((o) => ({ label: o.label, value: o.label }))" placeholder="Leave empty" @update:model-value="values[f.id] = $event" />
            <UInput v-else :model-value="values[f.id] ?? ''" placeholder="Leave empty" @update:model-value="values[f.id] = String($event)" />
          </UFormField>
        </div>
        <div class="flex gap-2"><UInput :model-value="prefilled" readonly class="flex-1" aria-label="Prefilled link" /><UButton color="neutral" variant="outline" icon="i-lucide-copy" label="Copy" @click="copyText(prefilled, 'Link copied')" /></div>
      </SettingsGroup>
    </div>
  </div>
</template>
