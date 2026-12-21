<script setup lang="ts">
import { STATUS_LABEL, type ResponseStatus } from "#shared/forms/types";

const props = defineProps<{ value: string; label?: string }>();
const COLOR: Record<string, "primary" | "success" | "warning" | "error" | "neutral"> = { submitted: "primary", in_review: "neutral", needs_info: "warning", accepted: "success", rejected: "error" };
const text = computed(() => props.label ?? STATUS_LABEL[props.value as ResponseStatus] ?? props.value);
</script>

<template><UBadge size="sm" variant="subtle" :color="COLOR[value] ?? 'neutral'" :label="text" /></template>
