<script setup lang="ts">
// A response, question by question. Scored questions carry stars for reviewers.
import type { Answers, FileRef, FormDefinition, FormField, PaymentValue, ScheduleValue, TableValue } from "#shared/forms/types";
import { displayAnswer, fmtBytes, isInput, isUpload } from "#shared/forms/fields";
import { empty } from "#shared/forms/logic";
import { renderMarkdown, stripMarkdown } from "#shared/forms/markdown";
import { SOCIALS } from "#shared/forms/social";
import { fmtSlot } from "#shared/forms/schedule";

type StoredFile = FileRef & { url: string };
const props = defineProps<{
  definition: FormDefinition;
  answers: Answers;
  files: StoredFile[];
  scored?: { id: string; rubric: string | null; weight: number }[];
  parts?: Record<string, number>;
  /** Other reviewers' ratings by question. */
  otherParts?: Record<string, number[]>;
  canRate?: boolean;
  /** Blind review: answers that could say who this is, shown only on request. */
  folded?: Answers;
}>();
const emit = defineEmits<{ rate: [fieldId: string, value: number] }>();
const fileMap = computed(() => new Map(props.files.map((f) => [f.id, f])));
const scoredBy = computed(() => new Map((props.scored ?? []).map((s) => [s.id, s])));
const revealed = ref(new Set<string>());
const isFolded = (f: FormField) => !!props.folded && f.id in props.folded && !revealed.value.has(f.id);
const valueOf = (f: FormField) => props.answers[f.id] ?? (revealed.value.has(f.id) ? props.folded?.[f.id] : undefined);
const filesOf = (f: FormField) => ([valueOf(f) ?? []].flat() as string[]).flatMap((id) => (fileMap.value.has(id) ? [fileMap.value.get(id)!] : []));
const pages = computed(() => props.definition.pages.map((p) => ({ ...p, fields: p.fields.filter((f) => isInput(f.type) && (f.type !== "hidden" || !empty(valueOf(f)))) })).filter((p) => p.fields.length));
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const isLink = (f: FormField) => f.type === "url" || f.type === "github";
const average = (xs: number[] | undefined) => (xs?.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
</script>

<template>
  <div class="grid gap-7">
    <section v-for="p in pages" :key="p.id">
      <h3 v-if="p.title && pages.length > 1" class="mb-3 text-sm font-medium text-highlighted">{{ stripMarkdown(p.title) }}</h3>
      <dl class="grid gap-5">
        <div v-for="f in p.fields" :key="f.id">
          <dt class="text-xs text-muted">{{ stripMarkdown(f.label) }}</dt>
          <dd class="mt-1 text-sm text-highlighted">
            <UButton v-if="isFolded(f)" size="xs" color="neutral" variant="outline" icon="i-lucide-eye" label="Hidden, might say who this is" @click="revealed = new Set([...revealed, f.id])" />
            <span v-else-if="empty(valueOf(f))" class="text-dimmed">No answer</span>
            <div v-else-if="isUpload(f.type)" class="flex flex-wrap gap-2">
              <template v-for="file in filesOf(f)" :key="file.id">
                <audio v-if="f.type === 'audio'" :src="file.url" controls class="h-9 w-full max-w-sm" />
                <a v-else-if="file.mime.startsWith('image/') && file.mime !== 'image/svg+xml'" :href="file.url" target="_blank" rel="noopener" class="block overflow-hidden rounded-md border border-default bg-white"><img :src="file.url" :alt="file.name" class="h-32 max-w-64 object-contain" /></a>
                <UButton v-else size="sm" color="neutral" variant="outline" icon="i-lucide-file" :label="`${file.name} (${fmtBytes(file.size)})`" :to="file.url" target="_blank" external />
              </template>
            </div>
            <span v-else-if="isLink(f)" class="grid justify-items-start gap-1"><a v-for="l in String(valueOf(f)).split('\n')" :key="l" :href="l" target="_blank" rel="noopener noreferrer nofollow" class="break-all text-primary hover:underline">{{ l }}</a></span>
            <a v-else-if="f.type === 'email'" :href="`mailto:${valueOf(f)}`" class="text-primary hover:underline">{{ valueOf(f) }}</a>
            <span v-else-if="f.type === 'color'" class="flex items-center gap-2"><i class="size-4 rounded border border-default" :style="{ background: String(valueOf(f)) }" />{{ valueOf(f) }}</span>
            <div v-else-if="f.type === 'rich_text'" class="fw-md" v-html="renderMarkdown(String(valueOf(f)))" />
            <ul v-else-if="f.type === 'social'" class="grid gap-1">
              <li v-for="[key, link] in Object.entries(valueOf(f) as Record<string, string>)" :key="key" class="flex items-center gap-2"><UIcon :name="SOCIALS.find((x) => x.key === key)?.icon ?? 'i-lucide-link'" class="size-4 text-muted" /><a :href="link" target="_blank" rel="noopener noreferrer nofollow" class="break-all text-primary hover:underline">{{ link }}</a></li>
            </ul>
            <template v-else-if="f.type === 'schedule'">{{ fmtSlot(valueOf(f) as ScheduleValue, zone) }}</template>
            <template v-else-if="f.type === 'payment'">{{ displayAnswer(f, valueOf(f)) }} <span class="text-muted">{{ (valueOf(f) as PaymentValue).id }}</span></template>
            <span v-else-if="f.type === 'password'" class="text-muted">Entered (passwords aren't saved)</span>
            <div v-else-if="f.type === 'table'" class="overflow-x-auto">
              <table class="w-full border border-default text-left">
                <thead class="bg-elevated/60 text-xs"><tr><th v-for="c in f.columns" :key="c.id" class="px-2.5 py-1.5 font-medium">{{ c.label }}</th></tr></thead>
                <tbody class="divide-y divide-default"><tr v-for="(row, i) in (valueOf(f) as TableValue).rows" :key="i"><td v-for="c in f.columns" :key="c.id" class="px-2.5 py-1.5">{{ row[c.id] }}</td></tr></tbody>
              </table>
            </div>
            <ul v-else-if="Array.isArray(valueOf(f)) || f.type === 'matrix'" class="grid gap-0.5"><li v-for="(line, i) in displayAnswer(f, valueOf(f)).split(f.type === 'matrix' || f.type === 'consent' ? '; ' : ', ')" :key="i">{{ line }}</li></ul>
            <p v-else class="whitespace-pre-wrap break-words">{{ displayAnswer(f, valueOf(f), fileMap) }}</p>
          </dd>
          <div v-if="scoredBy.has(f.id) && (canRate || parts?.[f.id] || otherParts?.[f.id])" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <ResultsStars :model-value="parts?.[f.id]" :label="`Rate: ${stripMarkdown(f.label)}`" :readonly="!canRate" @update:model-value="emit('rate', f.id, $event ?? 0)" />
            <span v-if="average(otherParts?.[f.id]) !== null">Others: {{ average(otherParts?.[f.id])!.toFixed(1) }}</span>
            <span v-if="scoredBy.get(f.id)!.weight > 1">Counts {{ scoredBy.get(f.id)!.weight }}x</span>
            <span v-if="scoredBy.get(f.id)!.rubric" class="basis-full">{{ scoredBy.get(f.id)!.rubric }}</span>
          </div>
        </div>
      </dl>
    </section>
  </div>
</template>
