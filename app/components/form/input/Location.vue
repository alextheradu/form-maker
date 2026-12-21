<script setup lang="ts">
import type { FormField } from "#shared/forms/types";
import { RUN } from "../context";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [unknown] }>();
const run = inject(RUN)!;
const v = computed(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as { lat?: number | string; lng?: number | string }) : {}));
const locating = ref(false);
const error = ref<string | null>(null);
const set = (key: "lat" | "lng", e: Event) => emit("update:modelValue", { lat: v.value.lat ?? "", lng: v.value.lng ?? "", [key]: (e.target as HTMLInputElement).value });

function locate() {
  if (run.static) return;
  error.value = null;
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locating.value = false;
      emit("update:modelValue", { lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)) });
    },
    () => {
      locating.value = false;
      error.value = "Couldn't get your location. Allow it in your browser, or type the coordinates.";
    },
    { enableHighAccuracy: true, timeout: 15_000 },
  );
}
</script>

<template>
  <div>
    <div class="fw-range">
      <input :id="inputId" class="fw-input" inputmode="decimal" placeholder="Latitude" aria-label="Latitude" :value="v.lat" :disabled="disabled" :aria-invalid="invalid" @input="set('lat', $event)" />
      <input class="fw-input" inputmode="decimal" placeholder="Longitude" aria-label="Longitude" :value="v.lng" :disabled="disabled" :aria-invalid="invalid" @input="set('lng', $event)" />
    </div>
    <button v-if="!disabled" type="button" class="fw-link-btn fw-locate" :disabled="locating" @click="locate"><UIcon name="i-lucide-locate-fixed" /> {{ locating ? "Finding you" : "Use my location" }}</button>
    <p v-if="error" class="fw-error" role="alert">{{ error }}</p>
  </div>
</template>
