<script setup lang="ts">
// Share: the link (and its slug), a QR code, prefilled links and embed codes.
import QRCode from "qrcode";
import { isInput } from "#shared/forms/fields";
import { allFields, SLUG } from "#shared/forms/logic";

const ctx = useFormAdmin();
const { form, data, can } = ctx;
const toast = useToast();
const url = computed(() => data.value!.url);
const base = computed(() => url.value.replace(/\/f\/[^/]+$/, ""));
const live = computed(() => form.value!.published && form.value!.status === "open");

// ---------- slug ----------
const slug = ref(form.value!.slug);
watch(() => form.value!.slug, (v) => (slug.value = v));
const slugOk = computed(() => SLUG.test(slug.value));
const savingSlug = ref(false);
async function saveSlug() {
  if (!slugOk.value || slug.value === form.value!.slug) return;
  savingSlug.value = true;
  try {
    await ctx.changeSlug(slug.value);
    toast.success("Link updated. The old one stops working.");
  } catch {
    slug.value = form.value!.slug;
  } finally {
    savingSlug.value = false;
  }
}

// ---------- QR ----------
const qr = ref("");
const qrDark = ref("#17171d");
watch(
  [url, qrDark],
  async () => {
    if (import.meta.client) qr.value = await QRCode.toDataURL(url.value, { width: 640, margin: 2, color: { dark: qrDark.value, light: "#ffffff" }, errorCorrectionLevel: "M" });
  },
  { immediate: true },
);
function downloadQr() {
  const a = document.createElement("a");
  a.href = qr.value;
  a.download = `${form.value!.slug}-qr.png`;
  a.click();
}

// ---------- prefill links ----------
const prefillable = computed(() => allFields(form.value!.definition).filter((f) => isInput(f.type) && f.ref && !["file", "signature", "matrix", "ranking", "availability", "consent", "address"].includes(f.type)));
const values = ref<Record<string, string>>({});
const prefillUrl = computed(() => {
  const q = new URLSearchParams();
  for (const f of prefillable.value) {
    const key = f.type === "hidden" && f.prefill?.source === "url" ? f.prefill.value : f.ref!;
    const v = values.value[f.id];
    if (v) q.set(key, v);
  }
  const s = q.toString();
  return s ? `${url.value}?${s}` : url.value;
});
const hiddenParams = computed(() => allFields(form.value!.definition).filter((f) => f.prefill?.source === "url").map((f) => ({ label: f.label, param: f.prefill!.value })));

// ---------- embeds ----------
type Kind = "standard" | "popup" | "slider" | "iframe";
const kind = ref<Kind>("standard");
const height = ref(640);
const buttonText = ref("Open the form");
const code = computed(() => {
  const s = form.value!.slug;
  const script = `<script src="${base.value}/embed.js" async><\/script>`;
  switch (kind.value) {
    case "standard":
      return `<div data-formwork="${s}" data-height="${height.value}"></div>\n${script}`;
    case "popup":
      return `<button data-formwork-popup="${s}">${escapeHtml(buttonText.value)}</button>\n${script}`;
    case "slider":
      return `<button data-formwork-slider="${s}">${escapeHtml(buttonText.value)}</button>\n${script}`;
    default:
      return `<iframe src="${base.value}/embed/${s}" width="100%" height="${height.value}" style="border:0;max-width:100%" title="${escapeHtml(form.value!.title)}" allow="clipboard-write" loading="lazy"></iframe>`;
  }
});
function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
</script>

<template>
  <div v-if="form && data" class="page share stack stack-lg">
    <div v-if="!form.published" class="panel row" style="background: #fff7e0; border-color: #f3d27a">
      <span class="grow">This form isn't published yet, so the link shows “not published” to everyone else. Publish it from the top right when you're ready.</span>
    </div>
    <div v-else-if="form.status !== 'open'" class="panel row" style="background: #fff7e0; border-color: #f3d27a">
      <span class="grow">This form is {{ form.status }}, so people see your closed message instead of the questions.</span>
      <button v-if="can('editor') && form.status !== 'archived'" class="btn btn-sm" @click="ctx.setStatus('open')">Reopen</button>
    </div>

    <section class="card card-pad stack">
      <h2>Link</h2>
      <div class="row">
        <input class="input mono grow" :value="url" readonly aria-label="Form link" @focus="($event.target as HTMLInputElement).select()" />
        <button class="btn btn-primary" @click="copyText(url, 'Link copied')">Copy</button>
        <a class="btn" :href="url" target="_blank" rel="noopener">Open</a>
      </div>
      <div v-if="can('editor')" class="field">
        <label>Customize the link</label>
        <div class="row">
          <span class="muted mono small">{{ base }}/f/</span>
          <input v-model="slug" class="input input-sm mono" style="max-width: 260px" aria-label="Link name" @keydown.enter="saveSlug" />
          <button class="btn btn-sm" :disabled="!slugOk || slug === form.slug || savingSlug" @click="saveSlug">Save</button>
        </div>
        <span v-if="!slugOk" class="field-error">Lowercase letters, numbers and dashes only.</span>
      </div>
    </section>

    <div class="share-grid">
      <section class="card card-pad stack">
        <h2>QR code</h2>
        <img v-if="qr" :src="qr" :alt="`QR code for ${url}`" class="qr" />
        <div class="row">
          <UiColor v-model="qrDark" />
          <div class="grow" />
          <button class="btn btn-sm" :disabled="!qr" @click="downloadQr">Download PNG</button>
        </div>
      </section>

      <section class="card card-pad stack">
        <h2>Prefilled link</h2>
        <p class="text-2 small">Fill in answers ahead of time, for example someone's name or where they came from. Anyone can still change them unless the question's prefill is locked.</p>
        <div v-if="prefillable.length" class="stack stack-sm prefill-list">
          <div v-for="f in prefillable" :key="f.id" class="row">
            <label class="small ellipsis" style="width: 45%" :title="f.label" :for="`pf-${f.id}`">{{ f.label }}</label>
            <input :id="`pf-${f.id}`" v-model="values[f.id]" class="input input-sm grow" :placeholder="f.type === 'hidden' ? `?${f.prefill?.value ?? f.ref}=` : `?${f.ref}=`" />
          </div>
        </div>
        <p v-else class="muted small">No questions can be prefilled yet.</p>
        <div class="row">
          <input class="input input-sm mono grow" :value="prefillUrl" readonly aria-label="Prefilled link" />
          <button class="btn btn-sm" @click="copyText(prefillUrl, 'Prefilled link copied')">Copy</button>
        </div>
        <p v-if="hiddenParams.length" class="field-hint">
          Hidden fields read <code v-for="h in hiddenParams" :key="h.param" style="margin-right: 4px">?{{ h.param }}=</code>from the link, e.g. to track where people came from.
        </p>
      </section>
    </div>

    <section class="card card-pad stack">
      <div class="brow">
        <h2>Embed on your site</h2>
        <UiSeg v-model="kind" :options="[{ value: 'standard', label: 'Inline' }, { value: 'popup', label: 'Popup' }, { value: 'slider', label: 'Slide-in' }, { value: 'iframe', label: 'Plain iframe' }]" />
      </div>
      <p class="text-2 small">
        <template v-if="kind === 'standard'">The form sits in your page and grows to fit. Your page's link parameters pass through for prefilling.</template>
        <template v-else-if="kind === 'popup'">A button that opens the form in a centered popup.</template>
        <template v-else-if="kind === 'slider'">A button that slides the form in from the right.</template>
        <template v-else>A plain iframe, for sites that don't allow scripts. It won't resize itself.</template>
      </p>
      <div class="row row-wrap">
        <BuilderNum v-if="kind === 'standard' || kind === 'iframe'" :model-value="height" label="Starting height (px)" :min="200" :max="3000" @update:model-value="height = $event ?? 640" />
        <div v-else class="field" style="min-width: 260px">
          <label>Button text</label>
          <input v-model="buttonText" class="input input-sm" />
        </div>
      </div>
      <div class="code">
        <pre>{{ code }}</pre>
        <button class="btn btn-sm" @click="copyText(code, 'Embed code copied')">Copy</button>
      </div>
      <div class="field">
        <label>Preview</label>
        <div v-if="live" class="embed-preview">
          <iframe :src="`/embed/${form.slug}`" :title="`${form.title} embed preview`" :style="{ height: `${Math.min(height, 720)}px` }" loading="lazy" />
        </div>
        <p v-else class="muted small">The preview shows up once the form is published and open.</p>
      </div>
    </section>
  </div>
</template>

<style>
.share {
  max-width: 980px;
}
.share-grid {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 20px;
}
.qr {
  width: 100%;
  max-width: 260px;
  aspect-ratio: 1;
  border-radius: 12px;
  border: 1px solid var(--border);
  align-self: center;
}
.prefill-list {
  max-height: 260px;
  overflow: auto;
}
.code {
  position: relative;
  background: #17171d;
  color: #e5e7eb;
  border-radius: 10px;
  padding: 14px 16px;
}
.code pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
  font-family: var(--mono);
  font-size: 12px;
  padding-right: 64px;
}
.code .btn {
  position: absolute;
  top: 10px;
  right: 10px;
}
.embed-preview {
  border: 1px dashed var(--border-strong);
  border-radius: 12px;
  overflow: hidden;
  background: repeating-linear-gradient(45deg, var(--surface-2) 0 10px, var(--surface) 10px 20px);
}
.embed-preview iframe {
  display: block;
  width: 100%;
  border: 0;
}
@media (max-width: 760px) {
  .share-grid {
    grid-template-columns: 1fr;
  }
}
</style>
