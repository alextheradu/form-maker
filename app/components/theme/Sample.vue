<script setup lang="ts">
// A theme on a real form, scaled down, for looking before applying.
import type { FormField } from "#shared/forms/types";
import type { Theme } from "#shared/theme/schema";
import { DEFAULT_LABELS } from "#shared/forms/types";
import { RUN, type RunCtx } from "~/components/form/context";
import FieldBlock from "~/components/form/Field.vue";
import FormTheme from "~/components/form/Theme.vue";

defineProps<{ theme: Theme; title?: string }>();
provide(RUN, { slug: "", preview: true, static: true, labels: DEFAULT_LABELS, keyed: false, files: new Map(), headers: () => ({}), answers: () => ({}), url: {}, due: () => 0 } as RunCtx);
const FIELDS: (FormField & { value?: unknown })[] = [
  { id: "s_name", type: "short_text", label: "What should we call you?", required: true, value: "Alex" },
  { id: "s_email", type: "email", label: "Email", help: "We only use this to reply to you.", placeholder: "you@example.com" },
  { id: "s_pick", type: "single_choice", label: "How did you hear about us?", options: [{ id: "a", label: "A friend" }, { id: "b", label: "Slack" }, { id: "c", label: "Somewhere else" }], value: "b" },
];
const same = (s: string | undefined) => s ?? "";
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-default">
    <div class="h-[166.67%] w-[166.67%] origin-top-left scale-60">
      <FormTheme :theme="theme" :title="title || 'Your form'" contained>
        <section class="fw-page">
          <header class="fw-header">
            <h1 class="fw-title">{{ title || "Your form" }}</h1>
            <p class="fw-description">Takes about five minutes.</p>
          </header>
          <div class="pointer-events-none" inert>
            <div class="fw-fields"><FieldBlock v-for="f in theme.layout.mode === 'focus' ? FIELDS.slice(2) : FIELDS" :key="f.id" :field="f" :model-value="f.value" :pipe="same" /></div>
            <div class="fw-nav"><span class="fw-btn fw-btn-secondary">Back</span><span class="fw-btn fw-btn-primary">Next</span></div>
          </div>
        </section>
      </FormTheme>
    </div>
  </div>
</template>
