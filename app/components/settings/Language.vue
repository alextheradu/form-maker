<script setup lang="ts">
import { DEFAULT_LABELS, type Labels } from "#shared/forms/types";

const { form } = useFormAdmin();
const labels = computed(() => form.value!.settings.labels);
const NAMES: Record<keyof Labels, string> = { start: "Start button", next: "Next button", back: "Back button", submit: "Submit button", other: "Other option", choose: "Dropdown placeholder", required: "Required (read by screen readers)" };
</script>

<template>
  <SettingsGroup title="Words on the form" description="Change these to run the form in another language. Buttons can also be edited on the page.">
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField v-for="(name, key) in NAMES" :key="key" :label="name"><UInput v-model="labels[key]" :placeholder="DEFAULT_LABELS[key]" /></UFormField>
    </div>
  </SettingsGroup>
</template>
