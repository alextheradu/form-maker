<script setup lang="ts">
import type { FormField } from "#shared/forms/types";

defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [string]; enter: []; blur: [] }>();
const shown = ref(false);
</script>

<template>
  <div class="fw-input fw-secret">
    <input
      :id="inputId"
      :type="shown ? 'text' : 'password'"
      :value="typeof modelValue === 'string' ? modelValue : ''"
      :placeholder="modelValue === true ? 'Entered before. Type to change it.' : field.placeholder"
      :disabled="disabled"
      :aria-invalid="invalid"
      :aria-describedby="describedBy"
      autocomplete="off"
      maxlength="200"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @blur="emit('blur')"
      @keydown.enter.prevent="emit('enter')"
    />
    <button type="button" :aria-label="shown ? 'Hide' : 'Show'" @click="shown = !shown"><UIcon :name="shown ? 'i-lucide-eye-off' : 'i-lucide-eye'" /></button>
  </div>
</template>
