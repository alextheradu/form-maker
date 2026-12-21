<script setup lang="ts">
// Draw to sign. Saved as a PNG upload when the pen lifts.
import type { FormField } from "#shared/forms/types";
import { RUN } from "../context";
import { uploadAnswer } from "../upload";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [string[] | null] }>();
const run = inject(RUN)!;
const canvas = ref<HTMLCanvasElement | null>(null);
const signed = computed(() => Array.isArray(props.modelValue) && props.modelValue.length > 0);
const status = ref<"idle" | "saving" | "error">("idle");
let last: { x: number; y: number } | null = null;

function pen() {
  const c = canvas.value!;
  const ratio = window.devicePixelRatio || 1;
  if (c.width !== Math.round(c.clientWidth * ratio)) {
    c.width = Math.round(c.clientWidth * ratio);
    c.height = Math.round(c.clientHeight * ratio);
  }
  const g = c.getContext("2d")!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.lineWidth = 2.2;
  g.lineCap = "round";
  g.lineJoin = "round";
  return g;
}
const at = (e: PointerEvent) => {
  const r = canvas.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
function line(to: { x: number; y: number }) {
  const g = pen();
  g.beginPath();
  g.moveTo(last!.x, last!.y);
  g.lineTo(to.x, to.y);
  g.stroke();
  last = to;
}
function down(e: PointerEvent) {
  if (props.disabled || run.static) return;
  canvas.value!.setPointerCapture(e.pointerId);
  last = at(e);
  line(last);
}
function move(e: PointerEvent) {
  if (last) line(at(e));
}
async function up() {
  if (!last) return;
  last = null;
  status.value = "saving";
  const png = await new Promise<Blob | null>((done) => canvas.value!.toBlob(done, "image/png"));
  try {
    const saved = await uploadAnswer(run, props.field.id, png!, "signature.png");
    run.files.set(saved.id, saved);
    emit("update:modelValue", [saved.id]);
    status.value = "idle";
  } catch {
    status.value = "error";
  }
}
function clear() {
  const c = canvas.value!;
  pen().clearRect(0, 0, c.width, c.height);
  status.value = "idle";
  emit("update:modelValue", null);
}
</script>

<template>
  <div>
    <div class="fw-signature">
      <canvas :id="inputId" ref="canvas" role="img" :aria-label="`Signature pad for ${field.label}`" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" />
    </div>
    <div class="fw-signature-actions">
      <span role="status">{{ status === "saving" ? "Saving" : status === "error" ? "Couldn't save it. Draw it again." : signed ? "Signed" : "Draw your signature" }}</span>
      <button v-if="signed && !disabled" type="button" class="fw-link-btn" @click="clear">Clear</button>
    </div>
  </div>
</template>
