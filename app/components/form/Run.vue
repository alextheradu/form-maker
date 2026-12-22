<script setup lang="ts">
// Runs a form: cover, pages (or one question at a time, or a chat), validation, submitting and
// endings. The rules for what comes next live in shared/forms/logic.ts, which the server runs too.
import type { Answers, FormDefinition, FormField, FormPage, Labels, Respondent } from "#shared/forms/types";
import { DEFAULT_LABELS } from "#shared/forms/types";
import type { Theme } from "#shared/theme/schema";
import { FIELDS, displayAnswer, isInput } from "#shared/forms/fields";
import { empty, interpolate, missingMessage, mustAnswer, paymentAmount, prefillAnswers, validateAnswers, walk } from "#shared/forms/logic";
import { toMinor } from "#shared/forms/money";
import { toSections } from "#shared/forms/rows";
import { renderMarkdown } from "#shared/forms/markdown";
import FormTheme from "./Theme.vue";
import FieldBlock from "./Field.vue";
import EndingView, { type Booking } from "./Ending.vue";
import FormHeader from "./Header.vue";
import FormSection from "./Section.vue";
import Progress from "./Progress.vue";
import ReviewList from "./ReviewList.vue";
import { RUN, type RunCtx } from "./context";
import { useTurnstile } from "./useTurnstile";
import { useVisit } from "./useVisit";

export type RunForm = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  definition: FormDefinition;
  theme: Theme;
  settings: { showProgress: boolean; allowBack: boolean; saveDrafts: boolean; captcha: boolean; labels: Labels; confirmation: string };
  versionId?: string | null;
};
export type EndingResult = {
  id: string | null;
  title: string;
  html: string;
  image: string | null;
  redirectUrl: string | null;
  redirectDelay: number;
  buttonLabel: string | null;
  buttonUrl: string | null;
  score: { score: number; max: number } | null;
  pdf?: boolean;
  bookings?: Booking[];
};

const props = withDefaults(
  defineProps<{
    form: RunForm;
    respondent?: Respondent;
    /** preview: runs the draft; nothing is saved or counted. */
    preview?: boolean;
    initialAnswers?: Answers | null;
    lockedIds?: string[];
    /** Changing a response that was already sent. */
    editing?: boolean;
    url?: Record<string, string>;
    embedded?: boolean;
    turnstileSiteKey?: string;
    turnstileScriptUrl?: string;
    badge?: string | null;
  }>(),
  { respondent: () => ({ signedIn: false, hca: {} }), initialAnswers: null, lockedIds: () => [], url: () => ({}), turnstileSiteKey: "", turnstileScriptUrl: "", badge: null },
);
const emit = defineEmits<{ submitted: [EndingResult & { responseId: string | null; sent?: unknown }] }>();

const def = computed(() => props.form.definition);
const theme = computed(() => props.form.theme);
const labels = computed(() => ({ ...DEFAULT_LABELS, ...props.form.settings.labels }));
const oneByOne = computed(() => theme.value.layout.mode === "focus" || theme.value.layout.mode === "chat");
const split = computed(() => theme.value.layout.mode === "split");
const visit = useVisit(() => props.form, { live: () => !props.preview && !props.editing, saveDrafts: () => props.form.settings.saveDrafts });

// ---------- answers ----------
const prefill = computed(() => prefillAnswers(def.value, props.respondent, props.url));
const locked = computed(() => new Set([...props.lockedIds, ...prefill.value.locked]));
const lockedAnswers = () => Object.fromEntries([...locked.value].flatMap((id) => (prefill.value.answers[id] === undefined ? [] : [[id, prefill.value.answers[id]!]])));
const answers = ref<Answers>({ ...prefill.value.answers, ...props.initialAnswers, ...lockedAnswers() });
const path = computed(() => walk(def.value, answers.value, props.respondent, props.url));
const steps = computed(() => path.value.steps);
const pipe = (text: string | undefined) => interpolate(text, path.value.env);
const files = reactive(new Map()) as RunCtx["files"];
const errors = ref<Record<string, string>>({});
const formError = ref<string | null>(null);

provide(RUN, reactive({ slug: computed(() => props.form.slug), preview: computed(() => !!props.preview), static: false, labels, keyed: oneByOne, files, headers: visit.headers, answers: () => answers.value, url: props.url, due: (f: FormField) => toMinor(paymentAmount(f, path.value.env), f.payment?.currency ?? "usd") }) as unknown as RunCtx);

function setAnswer(id: string, value: unknown) {
  if (locked.value.has(id)) return;
  answers.value = { ...answers.value, [id]: value as Answers[string] };
  clearError(id);
  visit.remember(answers.value);
}
function clearError(id: string) {
  const { [id]: _, ...rest } = errors.value;
  errors.value = rest;
}

// ---------- where they are ----------
type Item = { key: string; page: FormPage; field: FormField | null };
const stage = ref<"cover" | "form" | "done">(def.value.welcome?.enabled && !props.initialAnswers && !props.editing ? "cover" : "form");
const visibleFields = (fields: FormField[]) => fields.filter((f) => f.type !== "hidden");

/** Pages layouts move by page; one-at-a-time layouts by item (each block, plus review pages). */
const items = computed<Item[]>(() =>
  steps.value.flatMap(({ page, fields }): Item[] => (page.kind === "review" ? [{ key: page.id, page, field: null }] : visibleFields(fields).filter((f) => f.type !== "section").map((field) => ({ key: field.id, page, field })))),
);
const position = ref<string | null>(null);
const stops = computed(() => (oneByOne.value ? items.value.map((i) => i.key) : steps.value.map((s) => s.page.id)));
const index = computed(() => Math.max(0, stops.value.indexOf(position.value ?? "")));
const step = computed(() => steps.value[index.value]);
const item = computed(() => items.value[index.value]);
const page = computed(() => (oneByOne.value ? item.value?.page : step.value?.page));
const isLast = computed(() => index.value >= stops.value.length - 1);
const isFirst = computed(() => index.value === 0);
const direction = ref(1);
const canGoBack = computed(() => props.form.settings.allowBack && (index.value > 0 || !!def.value.welcome?.enabled));

function goTo(stop: string, dir = 1) {
  direction.value = dir;
  const from = page.value?.id;
  position.value = stop;
  if (dir > 0 && page.value && page.value.id !== from) visit.track("page", page.value.id);
  if (!oneByOne.value) scrollToTop();
}
function back() {
  formError.value = null;
  if (index.value > 0) goTo(stops.value[index.value - 1]!, -1);
  else if (def.value.welcome?.enabled) stage.value = "cover";
}
function start() {
  stage.value = "form";
  if (page.value) visit.track("page", page.value.id);
}

const groups = computed(() => (oneByOne.value ? [{ section: null, fields: item.value?.field ? [item.value.field] : [] }] : toSections(visibleFields(step.value?.fields ?? []))));
const numbers = computed(() => {
  const asked = theme.value.layout.questionNumbers ? steps.value.flatMap((s) => visibleFields(s.fields)).filter((f) => isInput(f.type)) : [];
  return new Map(asked.map((f, i) => [f.id, i + 1]));
});
const showProgress = computed(() => props.form.settings.showProgress && theme.value.progress.kind !== "none" && stage.value === "form" && stops.value.length > 1);

// ---------- checking and moving on ----------
function fieldError(f: FormField): string | null {
  if (!isInput(f.type)) return null;
  const checked = FIELDS[f.type].validate(answers.value[f.id] ?? null, f, {});
  if ("error" in checked) return checked.error;
  if (f.type === "payment" && props.preview) return null;
  return checked.value === null && mustAnswer(f, path.value.env) ? missingMessage(f) : null;
}
const folded = ref(new Set(def.value.pages.flatMap((p) => p.fields).filter((f) => f.type === "section" && f.collapsed).map((f) => f.id)));
const fold = (id: string, open: boolean) => (folded.value = new Set(open ? [...folded.value].filter((x) => x !== id) : [...folded.value, id]));
/** Said next to the button too: on a long page the answer itself may be out of sight. */
const toFix = computed(() => (oneByOne.value ? [] : Object.keys(errors.value).filter((id) => errors.value[id])));
function showErrors(found: Record<string, string>) {
  errors.value = found;
  for (const { section, fields } of toSections(step.value?.fields ?? [])) if (section && fields.some((f) => found[f.id])) fold(section.id, true);
  const first = Object.keys(found)[0];
  nextTick(() => {
    const el = document.querySelector<HTMLElement>(`[data-field="${first}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.querySelector<HTMLElement>("input, textarea, select, button")?.focus({ preventScroll: true });
  });
}
function next() {
  formError.value = null;
  if (oneByOne.value) {
    const field = item.value?.field;
    const problem = field && fieldError(field);
    if (problem) return showErrors({ [field.id]: problem });
  } else if (step.value) {
    const found = validateAnswers(def.value, answers.value, props.respondent, props.url, { skipPayments: props.preview }, step.value.page.id).errors;
    if (Object.keys(found).length) return showErrors(found);
    errors.value = {};
  }
  if (isLast.value) return submit();
  goTo(stops.value[index.value + 1]!);
}
function editFromReview(pageId: string, fieldId: string) {
  goTo(oneByOne.value ? fieldId : pageId, -1);
}

/** One at a time, picking an answer is enough to move on. */
let advance: ReturnType<typeof setTimeout> | undefined;
function picked(f: FormField) {
  if (f.type === "multi_choice" || f.type === "multi_select" || f.type === "consent" || (f.max ?? 1) > 1) return;
  clearTimeout(advance);
  advance = setTimeout(() => item.value?.field?.id === f.id && !isLast.value && !fieldError(f) && next(), 350);
}

// ---------- submitting ----------
const submitting = ref(false);
const result = ref<EndingResult | null>(null);
const honeypot = ref("");
const needsCaptcha = computed(() => !props.preview && !props.editing && props.form.settings.captcha && !!props.turnstileSiteKey);
const captcha = useTurnstile({ siteKey: () => props.turnstileSiteKey, scriptUrl: () => props.turnstileScriptUrl });
const captchaEl = captcha.el;

async function submit() {
  if (submitting.value) return;
  if (needsCaptcha.value && !captcha.token.value) {
    formError.value = "Please complete the check that you're human.";
    return;
  }
  submitting.value = true;
  try {
    const res = await $fetch<{ responseId: string | null; ending: EndingResult | null; sent?: unknown }>(`/api/f/${props.form.slug}/submit${props.preview ? "?preview=1" : ""}`, {
      method: "POST",
      headers: visit.headers(),
      body: { answers: answers.value, url: props.url, startedAt: visit.startedAt.value, embedded: !!props.embedded, captcha: captcha.token.value, edit: !!props.editing, website: honeypot.value },
    });
    result.value = res.ending ?? { id: null, title: "Thank you!", html: "", image: null, redirectUrl: null, redirectDelay: 0, buttonLabel: null, buttonUrl: null, score: null };
    stage.value = "done";
    visit.forget();
    emit("submitted", { ...result.value, responseId: res.responseId, sent: res.sent });
    if (result.value.redirectUrl) redirect(result.value.redirectUrl, result.value.redirectDelay);
    scrollToTop();
  } catch (e) {
    const err = e as { data?: { statusMessage?: string; data?: { errors?: Record<string, string> } } };
    const found = err.data?.data?.errors;
    if (found && Object.keys(found).length) {
      const first = Object.keys(found)[0]!;
      const at = oneByOne.value ? first : steps.value.find((s) => s.fields.some((f) => f.id === first))?.page.id;
      if (at) goTo(at, -1);
      showErrors(found);
    } else formError.value = err.data?.statusMessage ?? "Couldn't send it. Check your connection and try again.";
    captcha.reset();
  } finally {
    submitting.value = false;
  }
}

const redirectIn = ref(0);
let countdown: ReturnType<typeof setInterval> | undefined;
function redirect(url: string, delay: number) {
  const go = () => {
    if (!props.embedded || window.parent === window) return void (window.location.href = url);
    // embed.js moves the whole page. A plain iframe without it only moves itself.
    window.parent.postMessage({ type: "formwork:redirect", slug: props.form.slug, url }, "*");
    setTimeout(() => (window.location.href = url), 500);
  };
  if (!delay) return go();
  redirectIn.value = delay;
  countdown = setInterval(() => {
    if (--redirectIn.value > 0) return;
    clearInterval(countdown);
    go();
  }, 1000);
}

async function downloadPdf() {
  try {
    const pdf = await $fetch<Blob>(`/api/f/${props.form.slug}/pdf`, { headers: visit.headers(), responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(pdf);
    a.download = `${props.form.title}.pdf`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch {
    notifyError("Couldn't make the PDF. Try again.");
  }
}

// ---------- the page around it ----------
const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });
const fieldRefs = new Map<string, { key: (k: string) => void; focus: () => void }>();
const setRef = (id: string, el: unknown) => (el ? fieldRefs.set(id, el as never) : fieldRefs.delete(id));

function onKey(e: KeyboardEvent) {
  // Inputs handle their own Enter and mark the event as handled.
  if (e.defaultPrevented) return;
  const target = e.target as HTMLElement;
  if (target.isContentEditable) return;
  if (target.closest("button, a, .fw-combo, .fw-popup") && e.key === "Enter") return;
  if (stage.value === "cover" && e.key === "Enter") return start();
  if (!oneByOne.value || stage.value !== "form" || e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = target.matches("input:not([type=radio], [type=checkbox], [type=range]), textarea, select");
  if (e.key === "Enter" && !e.shiftKey && target.tagName !== "TEXTAREA") {
    e.preventDefault();
    next();
  } else if (!typing && e.key.length === 1 && item.value?.field) fieldRefs.get(item.value.field.id)?.key(e.key);
}
watch(position, async () => {
  if (!oneByOne.value) return;
  await nextTick();
  // After the transition, so scrolling to the input doesn't fight it.
  setTimeout(() => item.value?.field && fieldRefs.get(item.value.field.id)?.focus(), 300);
});

let heightObserver: ResizeObserver | undefined;
onMounted(() => {
  if (!props.initialAnswers && !props.preview && !props.editing) {
    const saved = visit.recall();
    if (saved) answers.value = { ...answers.value, ...saved, ...lockedAnswers() };
  }
  visit.track("view");
  if (stage.value === "form" && page.value) visit.track("page", page.value.id);
  window.addEventListener("keydown", onKey);
  if (props.embedded) {
    const report = () => window.parent.postMessage({ type: "formwork:height", slug: props.form.slug, height: Math.ceil(document.documentElement.scrollHeight) }, "*");
    heightObserver = new ResizeObserver(report);
    heightObserver.observe(document.body);
  }
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  heightObserver?.disconnect();
  clearTimeout(advance);
  clearInterval(countdown);
});

const panelImage = computed(() => (stage.value === "cover" ? def.value.welcome?.image : stage.value === "done" ? result.value?.image : page.value?.image) ?? null);
const nextLabel = computed(() => {
  if (isLast.value) return props.editing ? "Save changes" : labels.value.submit;
  const leavingPage = !oneByOne.value || items.value[index.value + 1]?.page.id !== page.value?.id;
  return (leavingPage && page.value?.nextLabel) || labels.value.next;
});
const saidSoFar = computed(() => items.value.slice(0, index.value));
const answerText = (f: FormField) => (empty(answers.value[f.id]) ? "Skipped" : displayAnswer(f, answers.value[f.id], files));
</script>

<template>
  <FormTheme :theme="theme" :title="form.title" :panel-image="panelImage" :class="{ 'fw-embedded': embedded }" :style="{ '--fw-dir': direction }">
    <template #top>
      <Progress v-if="showProgress && theme.progress.position === 'top'" class="fw-progress-top" kind="bar" :now="index" :total="stops.length" />
    </template>

    <div class="fw-step-host">
      <Transition :name="theme.layout.transition === 'none' ? '' : 'fw-step'" mode="out-in">
        <section v-if="stage === 'cover'" key="cover" class="fw-welcome">
          <img v-if="def.welcome?.image && !split" class="fw-welcome-image" :src="def.welcome.image" alt="" />
          <h1 class="fw-welcome-title">{{ pipe(def.welcome?.title || form.title) }}</h1>
          <div v-if="def.welcome?.body || form.description" class="fw-welcome-body fw-md" v-html="renderMarkdown(pipe(def.welcome?.body || form.description || ''))" />
          <div class="fw-nav"><button type="button" class="fw-btn fw-btn-primary" @click="start">{{ def.welcome?.buttonLabel || labels.start }}</button></div>
        </section>

        <EndingView v-else-if="stage === 'done' && result" key="done" :ending="result" :hide-image="split" @pdf="downloadPdf">
          <template #actions><slot name="ending-actions" /></template>
          <p v-if="redirectIn" class="fw-description">Taking you to the next page in {{ redirectIn }}</p>
        </EndingView>

        <section v-else :key="theme.layout.mode === 'chat' ? 'chat' : (stops[index] ?? 'empty')" :class="oneByOne ? `fw-${theme.layout.mode}` : 'fw-page'">
          <template v-if="isFirst">
            <FormHeader v-if="!oneByOne && !def.welcome?.enabled">
              <h1 class="fw-title">{{ form.title }}</h1>
              <div v-if="form.description" class="fw-description fw-md" v-html="renderMarkdown(pipe(form.description))" />
            </FormHeader>
            <slot name="banner" />
          </template>
          <Progress v-if="showProgress && theme.progress.position === 'card'" :kind="theme.progress.kind" :now="index" :total="stops.length" />

          <template v-if="theme.layout.mode === 'chat'">
            <template v-for="i in saidSoFar" :key="i.key">
              <div class="fw-bubble fw-bubble-q fw-md" v-html="renderMarkdown(pipe(i.field?.label ?? i.page.title))" />
              <button v-if="i.field && isInput(i.field.type)" type="button" class="fw-bubble fw-bubble-a" :aria-label="`Change answer: ${answerText(i.field)}`" @click="goTo(i.key, -1)">{{ answerText(i.field) }}</button>
            </template>
            <div v-if="item?.field && isInput(item.field.type)" class="fw-bubble fw-bubble-q">
              <span class="fw-md" v-html="renderMarkdown(pipe(item.field.label))" />
              <div v-if="item.field.help" class="fw-help fw-md" v-html="renderMarkdown(pipe(item.field.help))" />
            </div>
          </template>
          <template v-else>
            <img v-if="page?.image && !split" class="fw-page-image" :src="page.image" alt="" />
            <div v-if="page?.title || page?.description" class="fw-page-head">
              <h2 v-if="page.title" class="fw-page-title">{{ pipe(page.title) }}</h2>
              <div v-if="page.description" class="fw-page-desc fw-md" v-html="renderMarkdown(pipe(page.description))" />
            </div>
          </template>

          <ReviewList v-if="page?.kind === 'review'" :steps="steps.slice(0, steps.findIndex((s) => s.page.id === page!.id))" :answers="answers" :files="files" :pipe="pipe" @edit="editFromReview" />
          <template v-for="(group, g) in groups" v-else :key="group.section?.id ?? g">
            <component :is="group.section ? FormSection : 'div'" v-bind="group.section ? { field: group.section, pipe, open: !folded.has(group.section.id), 'onUpdate:open': (v: boolean) => fold(group.section!.id, v) } : {}" class="fw-group">
              <div class="fw-fields">
                <FieldBlock
                  v-for="f in group.fields"
                  :key="f.id"
                  :ref="(el) => setRef(f.id, el)"
                  :field="oneByOne ? { ...f, width: undefined } : f"
                  :model-value="answers[f.id]"
                  :error="errors[f.id]"
                  :locked="locked.has(f.id)"
                  :number="numbers.get(f.id)"
                  :pipe="pipe"
                  @update:model-value="setAnswer(f.id, $event)"
                  @picked="oneByOne && picked(f)"
                  @enter="oneByOne && next()"
                  @blur="errors[f.id] && !fieldError(f) && clearError(f.id)"
                />
              </div>
            </component>
          </template>

          <div v-if="isLast && needsCaptcha" ref="captchaEl" class="fw-captcha" />
          <label class="fw-honeypot" aria-hidden="true">Website <input v-model="honeypot" name="website" tabindex="-1" autocomplete="off" /></label>
          <p v-if="formError" class="fw-error" role="alert">{{ formError }}</p>
          <p v-else-if="toFix.length" class="fw-error" role="alert"><button type="button" class="fw-to-fix" @click="showErrors(errors)">{{ toFix.length === 1 ? "1 answer needs fixing" : `${toFix.length} answers need fixing` }}</button></p>
          <div class="fw-nav">
            <button v-if="canGoBack" type="button" class="fw-btn fw-btn-secondary" @click="back">{{ labels.back }}</button>
            <button type="button" class="fw-btn fw-btn-primary" :disabled="submitting" @click="next"><UIcon v-if="submitting" name="i-lucide-loader-circle" class="fw-spinning" />{{ nextLabel }}</button>
          </div>
          <Progress v-if="showProgress && theme.progress.position === 'bottom'" :kind="theme.progress.kind" :now="index" :total="stops.length" />
        </section>
      </Transition>
    </div>

    <template #after>
      <p v-if="badge && !theme.branding.hideBadge" class="fw-badge"><a href="/" target="_blank" rel="noopener">Made with {{ badge }}</a></p>
    </template>
  </FormTheme>
</template>
