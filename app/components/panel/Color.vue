<script setup lang="ts">
import { isColor } from "#shared/theme/schema";

defineProps<{ label: string }>();
const model = defineModel<string>({ required: true });
const typed = ref(model.value);
watch(model, (v) => (typed.value = v));
function commit() {
  let v = typed.value.trim();
  if (/^[0-9a-f]{3,8}$/i.test(v)) v = `#${v}`;
  if (isColor(v)) model.value = v;
  else typed.value = model.value;
}
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <span class="text-sm">{{ label }}</span>
    <UPopover :content="{ side: 'right', align: 'start', sideOffset: 12 }">
      <button type="button" class="flex w-28 items-center gap-2 rounded-md border border-default px-2 py-1.5 hover:bg-elevated/50 cursor-pointer" :aria-label="`${label}: ${model}`">
        <span class="size-4 shrink-0 rounded-sm border border-black/10" :style="{ background: model }" />
        <span class="truncate text-xs text-muted">{{ model.toUpperCase() }}</span>
      </button>
      <template #content>
        <div class="grid gap-3 p-3">
          <UColorPicker v-model="model" size="sm" :throttle="60" />
          <UInput v-model="typed" size="sm" :aria-label="`${label} value`" @change="commit" />
        </div>
      </template>
    </UPopover>
  </div>
</template>
