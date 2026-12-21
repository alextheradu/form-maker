<script setup lang="ts">
// A URL field with an upload button (POST /api/assets) and a thumbnail.
const model = defineModel<string | undefined>();
const props = withDefaults(defineProps<{ label?: string; accept?: string; font?: boolean; placeholder?: string }>(), { accept: "image/png,image/jpeg,image/gif,image/webp", font: false, placeholder: "https://…" });
const busy = ref(false);
const input = ref<HTMLInputElement | null>(null);
async function pick(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  busy.value = true;
  try {
    model.value = await uploadAsset(file);
  } finally {
    busy.value = false;
    if (input.value) input.value.value = "";
  }
}
</script>

<template>
  <div class="field">
    <label v-if="label">{{ label }}</label>
    <div class="row">
      <span v-if="model && !props.font" class="img-thumb" :style="{ backgroundImage: `url('${model}')` }" />
      <input class="input input-sm grow" :value="model ?? ''" :placeholder="placeholder" @change="model = ($event.target as HTMLInputElement).value.trim() || undefined" />
      <button type="button" class="btn btn-sm" :disabled="busy" @click="input?.click()">
        <span v-if="busy" class="spinner" style="width: 12px; height: 12px" />{{ busy ? "" : "Upload" }}
      </button>
      <button v-if="model" type="button" class="btn btn-ghost btn-sm btn-icon" aria-label="Remove" @click="model = undefined">✕</button>
      <input ref="input" type="file" hidden :accept="font ? '.woff2,.woff,.ttf,.otf' : accept" @change="pick" />
    </div>
  </div>
</template>

<style>
.img-thumb {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 6px;
  border: 1px solid var(--border);
  background-size: cover;
  background-position: center;
}
</style>
