<script setup lang="ts">
// The answers column, shared by the inbox and blind review (like cont.d's Answers.tsx).
import type { AddressValue, AnswerValue, FileRef, FormDefinition, FormField, MatrixValue } from "#shared/forms/types";
import { displayAnswer, isInput, ratingMax, scaleRange } from "#shared/forms/fields";
import { renderMarkdown } from "#shared/forms/markdown";
import { BLOCKS, DAYS } from "#shared/forms/time";

type FileWithUrl = FileRef & { url: string };
type ScoredInfo = { id: string; label: string; rubric: string | null; weight: number };

const props = defineProps<{
  definition: FormDefinition;
  answers: Record<string, AnswerValue>;
  files: FileWithUrl[];
  /** Blind review: identifying answers, shown only on request. */
  folded?: Record<string, AnswerValue>;
  /** Per-question scoring: my ratings by field id; null hides the stars. */
  myParts?: Record<string, number> | null;
  /** Everyone else's ratings per field id. */
  otherParts?: Record<string, number[]>;
  scored?: ScoredInfo[];
  scoreDisabled?: boolean;
}>();
const emit = defineEmits<{ rate: [fieldId: string, value: number] }>();

const fileMap = computed(() => new Map(props.files.map((f) => [f.id, f])));
const revealed = ref(new Set<string>());
watch(
  () => props.answers,
  () => (revealed.value = new Set()),
);
const scoredById = computed(() => new Map((props.scored ?? []).map((s) => [s.id, s])));

const pages = computed(() =>
  props.definition.pages
    .map((p, i) => ({ id: p.id, title: p.title || (props.definition.pages.length > 1 ? `Page ${i + 1}` : ""), fields: p.fields.filter((f) => isInput(f.type)) }))
    .filter((p) => p.fields.length),
);

function valueOf(f: FormField): AnswerValue | undefined {
  if (props.folded && f.id in props.folded) return props.folded[f.id];
  return props.answers[f.id];
}
const isFolded = (f: FormField) => !!props.folded && f.id in props.folded && !revealed.value.has(f.id);
const reveal = (id: string) => (revealed.value = new Set([...revealed.value, id]));
const empty = (v: AnswerValue | undefined) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
const label = (f: FormField) => renderMarkdown(f.label).replace(/^<p>|<\/p>$/g, "");
const filesOf = (v: AnswerValue | undefined) => (Array.isArray(v) ? v.map((id) => fileMap.value.get(id) ?? { id, name: `File ${id.slice(0, 8)}`, size: 0, mime: "", url: "" }) : []);
const isImage = (mime: string) => /^image\/(png|jpeg|gif|webp)$/.test(mime);
const address = (v: AnswerValue | undefined) => {
  const a = (v ?? {}) as AddressValue;
  return [a.line1, a.line2, [a.city, a.state, a.postal].filter(Boolean).join(", "), a.country].filter(Boolean);
};
const matrixCell = (f: FormField, rowId: string) => {
  const v = ((props.answers[f.id] ?? {}) as MatrixValue)[rowId];
  const col = (id: string) => f.columns?.find((c) => c.id === id)?.label ?? id;
  return v === undefined ? "—" : Array.isArray(v) ? v.map(col).join(", ") : col(v);
};
const slots = (v: AnswerValue | undefined) => new Set(Array.isArray(v) ? v : []);
const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const avg = (xs: number[] | undefined) => (xs?.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
</script>

<template>
  <div class="answers">
    <section v-for="p in pages" :key="p.id" class="answers-page">
      <div v-if="p.title" class="section-title answers-page-title">{{ p.title }}</div>
      <div v-for="f in p.fields" :key="f.id" class="answer" :id="`a-${f.id}`">
        <div class="answer-label">
          <!-- eslint-disable-next-line vue/no-v-html -- renderMarkdown escapes everything first -->
          <span v-html="label(f)" />
          <span v-if="f.type === 'hidden'" class="badge tone-gray">hidden</span>
          <span v-if="f.required" class="answer-req" title="Required">*</span>
        </div>
        <div class="answer-value" :data-empty="empty(valueOf(f)) || undefined">
          <button v-if="isFolded(f) && !empty(valueOf(f))" type="button" class="reveal" @click="reveal(f.id)">Show — might identify them</button>
          <template v-else-if="empty(valueOf(f))">No answer</template>
          <template v-else-if="f.type === 'url' || f.type === 'github'">
            <a :href="String(valueOf(f))" target="_blank" rel="noreferrer noopener" class="answer-link">{{ valueOf(f) }}</a>
          </template>
          <template v-else-if="f.type === 'email'">
            <a :href="`mailto:${valueOf(f)}`" class="answer-link">{{ valueOf(f) }}</a>
          </template>
          <template v-else-if="f.type === 'file' || f.type === 'signature'">
            <div class="answer-files">
              <a v-for="file in filesOf(valueOf(f))" :key="file.id" :href="file.url || undefined" target="_blank" rel="noreferrer noopener" class="answer-file" :class="{ sig: f.type === 'signature' }">
                <img v-if="isImage(file.mime) && file.url" :src="file.url" :alt="file.name" loading="lazy" />
                <span v-else class="answer-file-icon" aria-hidden="true">📄</span>
                <span v-if="f.type !== 'signature'" class="answer-file-name">{{ file.name }}<span v-if="file.size" class="muted"> · {{ fmtSize(file.size) }}</span></span>
              </a>
            </div>
          </template>
          <template v-else-if="f.type === 'address'">
            <span v-for="(line, i) in address(valueOf(f))" :key="i" style="display: block">{{ line }}</span>
          </template>
          <template v-else-if="f.type === 'matrix'">
            <table class="answer-matrix">
              <tbody>
                <tr v-for="row in f.options ?? []" :key="row.id">
                  <th>{{ row.label }}</th>
                  <td>{{ matrixCell(f, row.id) }}</td>
                </tr>
              </tbody>
            </table>
          </template>
          <template v-else-if="f.type === 'availability'">
            <table class="avail">
              <thead>
                <tr>
                  <th />
                  <th v-for="d in DAYS" :key="d.key">{{ d.label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="b in BLOCKS" :key="b.key">
                  <th :title="b.hours">{{ b.label }}</th>
                  <td v-for="d in DAYS" :key="d.key" :data-on="slots(valueOf(f)).has(`${d.key}-${b.key}`) || undefined" />
                </tr>
              </tbody>
            </table>
          </template>
          <template v-else-if="f.type === 'color'">
            <span class="row"><span class="answer-swatch" :style="{ background: String(valueOf(f)) }" /><span class="mono">{{ valueOf(f) }}</span></span>
          </template>
          <template v-else-if="f.type === 'rating'">
            <span class="answer-rating">{{ "★".repeat(Number(valueOf(f))) }}<span class="muted">{{ "★".repeat(Math.max(0, ratingMax(f) - Number(valueOf(f)))) }}</span></span>
            <span class="muted small"> {{ valueOf(f) }}/{{ ratingMax(f) }}</span>
          </template>
          <template v-else-if="f.type === 'scale'">
            <strong>{{ valueOf(f) }}</strong>
            <span class="muted small"> on {{ scaleRange(f)[0] }}–{{ scaleRange(f)[1] }}</span>
          </template>
          <template v-else-if="f.type === 'ranking' && Array.isArray(valueOf(f))">
            <ol class="answer-rank">
              <li v-for="id in valueOf(f) as string[]" :key="id">{{ f.options?.find((o) => o.id === id)?.label ?? id }}</li>
            </ol>
          </template>
          <template v-else-if="f.type === 'multi_choice' && Array.isArray(valueOf(f))">
            <span class="answer-chips"><span v-for="(t, i) in displayAnswer(f, valueOf(f)).split(', ')" :key="i" class="badge tone-gray">{{ t }}</span></span>
          </template>
          <template v-else>{{ displayAnswer(f, valueOf(f), fileMap) }}</template>
        </div>
        <div v-if="myParts && scoredById.get(f.id)" class="answer-rate">
          <p v-if="scoredById.get(f.id)!.rubric" class="rubric">{{ scoredById.get(f.id)!.rubric }}</p>
          <div class="row row-wrap">
            <UiStars :model-value="myParts[f.id] ?? 0" :readonly="scoreDisabled" :size="20" @update:model-value="emit('rate', f.id, $event)" />
            <span v-if="(scoredById.get(f.id)!.weight ?? 1) > 1" class="badge tone-orange">Counts {{ scoredById.get(f.id)!.weight }}×</span>
            <span v-if="avg(otherParts?.[f.id]) !== null" class="muted small">Others {{ avg(otherParts?.[f.id])!.toFixed(1) }} ({{ otherParts![f.id]!.length }})</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style>
.answers {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.answers-page {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.answers-page-title {
  margin-bottom: 6px;
}
.answer {
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}
.answer:last-child {
  border-bottom: 0;
}
.answer-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 3px;
}
.answer-label p {
  margin: 0;
}
.answer-req {
  color: var(--danger);
}
.answer-value {
  font-size: 14px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.answer-value[data-empty] {
  color: var(--muted);
  font-style: italic;
}
.answer-link {
  color: var(--blue);
}
.answer-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  white-space: normal;
}
.answer-file {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 180px;
  text-decoration: none;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px;
  background: var(--surface-2);
}
.answer-file:hover {
  border-color: var(--border-strong);
}
.answer-file img {
  width: 168px;
  height: 110px;
  object-fit: cover;
  border-radius: 5px;
  background: #fff;
}
.answer-file.sig img {
  object-fit: contain;
}
.answer-file-icon {
  font-size: 28px;
  text-align: center;
}
.answer-file-name {
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.answer-matrix {
  border-collapse: collapse;
  font-size: 13px;
}
.answer-matrix th {
  text-align: left;
  font-weight: 500;
  color: var(--text-2);
  padding: 2px 12px 2px 0;
}
.answer-swatch {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
}
.answer-rating {
  color: #f5a623;
  letter-spacing: 1px;
}
.answer-rank {
  margin: 0;
  padding-left: 20px;
  white-space: normal;
}
.answer-chips {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  white-space: normal;
}
.answer-rate {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fff8e6;
  border: 1px solid #f6e3b0;
}
.rubric {
  font-size: 12px;
  color: var(--text-2);
  margin-bottom: 4px;
}
.reveal {
  border: 1px dashed var(--border-strong);
  background: var(--surface-2);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  color: var(--text-2);
  font-style: normal;
}
.avail {
  border-collapse: separate;
  border-spacing: 2px;
  font-size: 10px;
}
.avail th {
  font-weight: 500;
  color: var(--muted);
  padding: 0 4px;
  text-align: left;
  white-space: nowrap;
}
.avail thead th {
  text-align: center;
  padding: 0;
}
.avail td {
  width: 30px;
  height: 14px;
  border-radius: 3px;
  background: var(--surface-3);
}
.avail td[data-on] {
  background: var(--green);
}
</style>
