<script setup lang="ts">
// A theme on a real form, scaled down, for looking before applying.
import type { FormField } from "#shared/forms/types";
import type { Theme } from "#shared/theme/schema";
import { DEFAULT_LABELS } from "#shared/forms/types";
import { RUN, type RunCtx } from "~/components/form/context";
import FieldBlock from "~/components/form/Field.vue";
import FormHeader from "~/components/form/Header.vue";
import Progress from "~/components/form/Progress.vue";
import FormTheme from "~/components/form/Theme.vue";

defineProps<{ theme: Theme; title?: string }>();
provide(RUN, { slug: "", preview: true, static: true, labels: DEFAULT_LABELS, keyed: false, files: new Map(), headers: () => ({}), answers: () => ({}), url: {}, due: () => 0 } as RunCtx);
const FIELDS: (FormField & { value?: unknown })[] = [
  { id: "s_name", type: "short_text", label: "What should we call you?", required: true, value: "Alex" },
  { id: "s_email", type: "email", label: "Email", help: "We only use this to reply to you.", placeholder: "you@example.com" },
  { id: "s_pick", type: "single_choice", label: "How did you hear about us?", options: [{ id: "a", label: "A friend" }, { id: "b", label: "Slack" }, { id: "c", label: "Somewhere else" }], value: "b" },
];
const host = useTemplateRef("host");
/** A picture of the form as it looks now, or null if the browser can't make one. */
async function capture(): Promise<{ data: string; mime: string } | null> {
  const el = host.value?.querySelector<HTMLElement>(".fw-root");
  if (!el) return null;
  try {
    await document.fonts.ready;
    const { domToJpeg } = await import("modern-screenshot");
    const url = await domToJpeg(el, { width: el.offsetWidth, height: el.offsetHeight, quality: 0.85, timeout: 8000 });
    return { data: url.slice(url.indexOf(",") + 1), mime: "image/jpeg" };
  } catch {
    return null;
  }
}
defineExpose({ capture });
const same = (s: string | undefined) => s ?? "";
</script>

<template>
  <div ref="host" class="overflow-hidden rounded-lg border border-default">
    <div class="h-[166.67%] w-[166.67%] origin-top-left scale-60">
      <FormTheme :theme="theme" :title="title || 'Your form'" contained>
        <section class="fw-page">
          <FormHeader>
            <h1 class="fw-title">{{ title || "Your form" }}</h1>
            <p class="fw-description">Takes about five minutes.</p>
          </FormHeader>
          <Progress v-if="theme.progress.kind !== 'none' && theme.progress.position === 'card'" :kind="theme.progress.kind" :now="1" :total="3" />
          <div class="pointer-events-none" inert>
            <div class="fw-fields"><FieldBlock v-for="f in theme.layout.mode === 'focus' ? FIELDS.slice(2) : FIELDS" :key="f.id" :field="f" :model-value="f.value" :pipe="same" /></div>
            <div class="fw-nav"><span class="fw-btn fw-btn-secondary">Back</span><span class="fw-btn fw-btn-primary">Next</span></div>
          </div>
        </section>
      </FormTheme>
    </div>
  </div>
</template>
