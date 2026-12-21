<script setup lang="ts">
// Uploads go to the server straight away; the answer holds their ids.
import type { FormField } from "#shared/forms/types";
import { fmtBytes } from "#shared/forms/fields";
import { RUN } from "../context";
import { uploadAnswer } from "../upload";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const run = inject(RUN)!;
const ids = computed<string[]>(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []));
const max = computed(() => Math.max(1, props.field.max ?? 1));
const maxMb = computed(() => props.field.maxSizeMb ?? 10);
const uploading = ref<{ key: number; name: string; progress: number }[]>([]);
const error = ref<string | null>(null);
const over = ref(false);
const picker = ref<HTMLInputElement | null>(null);
let nextKey = 1;

async function add(list: FileList | null | undefined) {
  if (!list?.length || props.disabled || run.static) return;
  error.value = null;
  const room = max.value - ids.value.length;
  if (list.length > room) error.value = max.value === 1 ? "You can upload one file" : `You can upload up to ${max.value} files`;
  let current = ids.value;
  for (const file of [...list].slice(0, Math.max(0, room))) {
    if (file.size > maxMb.value * 1024 * 1024) {
      error.value = `${file.name} is larger than ${maxMb.value} MB`;
      continue;
    }
    const key = nextKey++;
    uploading.value.push({ key, name: file.name, progress: 0 });
    try {
      const saved = await uploadAnswer(run, props.field.id, file, file.name, (p) => (uploading.value.find((u) => u.key === key)!.progress = p));
      run.files.set(saved.id, { ...saved, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined });
      current = [...current, saved.id];
      emit("update:modelValue", current);
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      uploading.value = uploading.value.filter((u) => u.key !== key);
    }
  }
  if (picker.value) picker.value.value = "";
}

const accepted = computed(() => {
  const a = props.field.accept;
  if (!a) return "Any file";
  if (a === "image/*") return "Images";
  return a
    .split(",")
    .map((x) => x.trim().replace(/^\./, "").toUpperCase())
    .join(", ");
});
</script>

<template>
  <div>
    <button
      v-if="ids.length < max"
      :id="inputId"
      type="button"
      class="fw-drop"
      :class="{ over }"
      :disabled="disabled"
      :aria-describedby="`${inputId}-label`"
      @click="run.static || picker?.click()"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="
        over = false;
        add($event.dataTransfer?.files);
      "
    >
      <UIcon name="i-lucide-upload" />
      <span><strong>Choose {{ max === 1 ? "a file" : "files" }}</strong> or drag {{ max === 1 ? "it" : "them" }} here</span>
      <small>{{ accepted }}, up to {{ maxMb }} MB</small>
    </button>
    <input ref="picker" type="file" hidden :accept="field.accept || undefined" :multiple="max > 1" @change="add(($event.target as HTMLInputElement).files)" />
    <ul v-if="ids.length || uploading.length" class="fw-files">
      <li v-for="id in ids" :key="id" class="fw-file">
        <img v-if="run.files.get(id)?.preview" :src="run.files.get(id)!.preview" alt="" />
        <UIcon v-else name="i-lucide-file" />
        <span class="fw-file-name">{{ run.files.get(id)?.name ?? "Uploaded file" }}</span>
        <small v-if="run.files.has(id)">{{ fmtBytes(run.files.get(id)!.size) }}</small>
        <button v-if="!disabled" type="button" :aria-label="`Remove ${run.files.get(id)?.name ?? 'file'}`" @click="emit('update:modelValue', ids.filter((x) => x !== id))"><UIcon name="i-lucide-x" /></button>
      </li>
      <li v-for="u in uploading" :key="u.key" class="fw-file">
        <UIcon name="i-lucide-loader-circle" class="fw-spinning" />
        <span class="fw-file-name">{{ u.name }}</span>
        <progress :value="u.progress" max="1">{{ Math.round(u.progress * 100) }}%</progress>
      </li>
    </ul>
    <p v-if="error" class="fw-error" role="alert">{{ error }}</p>
  </div>
</template>
