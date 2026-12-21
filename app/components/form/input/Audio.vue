<script setup lang="ts">
// Records from the microphone and saves the recording as an upload.
import type { FormField } from "#shared/forms/types";
import { RUN } from "../context";
import { uploadAnswer } from "../upload";

const LIMIT_SECONDS = 300;
const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [string[] | null] }>();
const run = inject(RUN)!;
const state = ref<"idle" | "recording" | "saving">("idle");
const seconds = ref(0);
const error = ref<string | null>(null);
const id = computed(() => (Array.isArray(props.modelValue) ? (props.modelValue[0] as string | undefined) : undefined));
const playback = computed(() => (id.value ? run.files.get(id.value)?.preview : undefined));
let recorder: MediaRecorder | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

async function start() {
  if (props.disabled || run.static) return;
  error.value = null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    error.value = "Allow microphone access in your browser to record";
    return;
  }
  const chunks: Blob[] = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = async () => {
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    state.value = "saving";
    const type = recorder!.mimeType.split(";")[0] || "audio/webm";
    const blob = new Blob(chunks, { type });
    try {
      const saved = await uploadAnswer(run, props.field.id, blob, `recording.${type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"}`);
      run.files.set(saved.id, { ...saved, preview: URL.createObjectURL(blob) });
      emit("update:modelValue", [saved.id]);
    } catch (e) {
      error.value = (e as Error).message;
    }
    state.value = "idle";
  };
  recorder.start();
  seconds.value = 0;
  state.value = "recording";
  timer = setInterval(() => ++seconds.value >= LIMIT_SECONDS && recorder?.stop(), 1000);
}
onBeforeUnmount(() => {
  if (recorder?.state === "recording") recorder.stop();
});
const clock = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, "0")}`);
</script>

<template>
  <div>
    <div class="fw-input fw-audio">
      <template v-if="id && state === 'idle'">
        <audio v-if="playback" :src="playback" controls />
        <span v-else class="fw-file-name">Recording saved</span>
        <button v-if="!disabled" type="button" class="fw-link-btn" @click="emit('update:modelValue', null)">Remove</button>
      </template>
      <button v-else-if="state === 'recording'" :id="inputId" type="button" class="fw-audio-btn recording" @click="recorder?.stop()"><UIcon name="i-lucide-square" /> Stop <span>{{ clock }}</span></button>
      <button v-else :id="inputId" type="button" class="fw-audio-btn" :disabled="disabled || state === 'saving'" @click="start">
        <UIcon :name="state === 'saving' ? 'i-lucide-loader-circle' : 'i-lucide-mic'" :class="{ 'fw-spinning': state === 'saving' }" /> {{ state === "saving" ? "Saving" : "Record" }}
      </button>
    </div>
    <p v-if="error" class="fw-error" role="alert">{{ error }}</p>
  </div>
</template>
