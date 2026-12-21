<script setup lang="ts">
// Draw to sign. Saved as a PNG upload when they lift the pen.
import type { FileRef, FormField } from "#shared/forms/types";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const run = inject(RUN)!;
const canvas = ref<HTMLCanvasElement | null>(null);
const drawing = ref(false);
const dirty = ref(false);
const status = ref<"idle" | "saving" | "saved" | "error">(Array.isArray(props.modelValue) && props.modelValue.length ? "saved" : "idle");
let last: { x: number; y: number } | null = null;

function ctx() {
  const c = canvas.value!;
  const ratio = window.devicePixelRatio || 1;
  if (c.width !== c.clientWidth * ratio) {
    c.width = c.clientWidth * ratio;
    c.height = c.clientHeight * ratio;
  }
  const g = c.getContext("2d")!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.lineWidth = 2.4;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = "#111";
  return g;
}
const pos = (e: PointerEvent) => {
  const r = canvas.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
function down(e: PointerEvent) {
  if (props.disabled) return;
  canvas.value!.setPointerCapture(e.pointerId);
  drawing.value = true;
  last = pos(e);
  const g = ctx();
  g.beginPath();
  g.arc(last.x, last.y, 1.2, 0, Math.PI * 2);
  g.fillStyle = "#111";
  g.fill();
}
function move(e: PointerEvent) {
  if (!drawing.value || !last) return;
  const p = pos(e);
  const g = ctx();
  g.beginPath();
  g.moveTo(last.x, last.y);
  g.lineTo(p.x, p.y);
  g.stroke();
  last = p;
  dirty.value = true;
}
async function up() {
  if (!drawing.value) return;
  drawing.value = false;
  last = null;
  if (dirty.value) await save();
}
function clear() {
  const c = canvas.value!;
  ctx().clearRect(0, 0, c.width, c.height);
  dirty.value = false;
  status.value = "idle";
  emit("update:modelValue", null);
}
async function save() {
  if (run.static) return;
  status.value = "saving";
  const blob: Blob | null = await new Promise((r) => canvas.value!.toBlob(r, "image/png"));
  if (!blob) return;
  const fd = new FormData();
  fd.append("fieldId", props.field.id);
  fd.append("file", blob, "signature.png");
  try {
    const ref = await $fetch<FileRef>(`/api/f/${run.slug}/upload${run.preview ? "?preview=1" : ""}`, { method: "POST", body: fd, headers: run.headers() });
    run.files.set(ref.id, ref);
    emit("update:modelValue", [ref.id]);
    status.value = "saved";
  } catch {
    status.value = "error";
  }
}
</script>

<template>
  <div>
    <div class="fw-signature">
      <canvas
        :id="inputId"
        ref="canvas"
        role="img"
        :aria-label="`Signature pad for ${field.label}`"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @pointerleave="up"
      />
      <div class="fw-signature-line" />
    </div>
    <div class="fw-signature-actions">
      <span>
        <template v-if="status === 'saving'">Saving…</template>
        <template v-else-if="status === 'saved'">✓ Signed</template>
        <template v-else-if="status === 'error'">Couldn't save. Draw again.</template>
        <template v-else>Draw your signature above</template>
      </span>
      <button v-if="!disabled" type="button" class="fw-link-btn" @click="clear">Clear</button>
    </div>
  </div>
</template>
