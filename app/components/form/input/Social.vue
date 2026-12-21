<script setup lang="ts">
import type { FormField } from "#shared/forms/types";
import { SOCIALS } from "#shared/forms/social";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [Record<string, string>] }>();
const links = computed(() => (props.modelValue && typeof props.modelValue === "object" ? (props.modelValue as Record<string, string>) : {}));
const sites = computed(() => SOCIALS.filter((s) => props.field.platforms?.includes(s.key)));
</script>

<template>
  <div class="fw-social">
    <label v-for="(s, i) in sites" :key="s.key" class="fw-affix">
      <span class="fw-affix-part"><UIcon :name="s.icon" /></span>
      <input :id="i === 0 ? inputId : undefined" class="fw-input" :value="links[s.key] ?? ''" :placeholder="s.base ? `${s.label} username or link` : `${s.label} link`" :aria-label="s.label" :disabled="disabled" :aria-invalid="invalid" maxlength="300" autocapitalize="none" spellcheck="false" @input="emit('update:modelValue', { ...links, [s.key]: ($event.target as HTMLInputElement).value })" />
    </label>
  </div>
</template>
