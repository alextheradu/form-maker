<script setup lang="ts">
// Uploads go to the server straight away; the answer holds their ids.
import type { FileRef, FormField } from "#shared/forms/types";
import { fmtBytes } from "#shared/forms/fields";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const run = inject(RUN)!;
const ids = computed<string[]>(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []));
const max = computed(() => Math.max(1, props.field.max ?? 1));
const uploading = ref<{ name: string; progress: number }[]>([]);
const error = ref<string | null>(null);
const over = ref(false);
const input = ref<HTMLInputElement | null>(null);

function upload(file: File): Promise<FileRef> {
  return new Promise((resolve, reject) => {
    const item = reactive({ name: file.name, progress: 0 });
    uploading.value.push(item);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/f/${run.slug}/upload${run.preview ? "?preview=1" : ""}`);
    for (const [k, v] of Object.entries(run.headers())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && (item.progress = e.loaded / e.total);
    xhr.onload = () => {
      uploading.value = uploading.value.filter((u) => u !== item);
      let body: { statusMessage?: string } & Partial<FileRef> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.id) resolve(body as FileRef);
      else reject(new Error(body.statusMessage || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => {
      uploading.value = uploading.value.filter((u) => u !== item);
      reject(new Error("Upload failed. Check your connection."));
    };
    const fd = new FormData();
    fd.append("fieldId", props.field.id);
    fd.append("file", file);
    xhr.send(fd);
  });
}

async function add(list: FileList | File[] | null) {
  if (!list || props.disabled) return;
  error.value = null;
  if (run.static) {
    error.value = "Uploads work once the form is published.";
    return;
  }
  const files = [...list];
  const room = max.value - ids.value.length;
  if (files.length > room) error.value = room <= 0 ? `You can upload ${max.value === 1 ? "one file" : `${max.value} files`}.` : `Only the first ${room} will be added.`;
  const limit = (props.field.maxSizeMb ?? 10) * 1024 * 1024;
  for (const f of files.slice(0, Math.max(0, room))) {
    if (f.size > limit) {
      error.value = `${f.name} is too big (max ${props.field.maxSizeMb ?? 10} MB).`;
      continue;
    }
    try {
      const ref = await upload(f);
      run.files.set(ref.id, { ...ref, preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined });
      emit("update:modelValue", max.value === 1 ? [ref.id] : [...ids.value, ref.id]);
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
  if (input.value) input.value.value = "";
}
function remove(id: string) {
  emit("update:modelValue", ids.value.filter((x) => x !== id));
}
const acceptHint = computed(() => {
  const a = props.field.accept;
  if (!a) return "";
  if (a === "image/*") return "Images";
  return a.split(",").map((s) => s.trim().replace(/^\./, "").toUpperCase()).join(", ");
});
</script>

<template>
  <div>
    <div
      v-if="ids.length < max"
      class="fw-drop"
      :class="{ over }"
      role="button"
      tabindex="0"
      :aria-labelledby="`${inputId}-label`"
      @click="input?.click()"
      @keydown.enter.prevent="input?.click()"
      @keydown.space.prevent="input?.click()"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="
        over = false;
        add($event.dataTransfer?.files ?? null);
      "
    >
      <div><strong>Click to upload</strong> or drag {{ max === 1 ? "a file" : "files" }} here</div>
      <div style="font-size: 0.85em; margin-top: 4px">
        {{ [acceptHint, `up to ${field.maxSizeMb ?? 10} MB`, max > 1 ? `${max - ids.length} more` : ""].filter(Boolean).join(" · ") }}
      </div>
      <input :id="inputId" ref="input" type="file" hidden :accept="field.accept || undefined" :multiple="max > 1" :disabled="disabled" @change="add(($event.target as HTMLInputElement).files)" />
    </div>
    <div v-if="ids.length || uploading.length" class="fw-files">
      <div v-for="id in ids" :key="id" class="fw-file">
        <img v-if="run.files.get(id)?.preview" :src="run.files.get(id)!.preview" alt="" />
        <span v-else aria-hidden="true">📄</span>
        <span class="fw-file-name">{{ run.files.get(id)?.name ?? "Uploaded file" }}</span>
        <span v-if="run.files.get(id)" style="opacity: 0.6; font-size: 0.85em">{{ fmtBytes(run.files.get(id)!.size) }}</span>
        <button v-if="!disabled" type="button" :aria-label="`Remove ${run.files.get(id)?.name ?? 'file'}`" @click="remove(id)">✕</button>
      </div>
      <div v-for="u in uploading" :key="u.name" class="fw-file">
        <span class="fw-spin" />
        <span class="fw-file-name">{{ u.name }}</span>
        <div class="fw-progress-mini"><div :style="{ width: `${Math.round(u.progress * 100)}%` }" /></div>
      </div>
    </div>
    <div v-if="error" class="fw-error">{{ error }}</div>
  </div>
</template>
