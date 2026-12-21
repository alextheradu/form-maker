<script setup lang="ts">
// The form renderer: welcome screen, pages (or one question at a time, or chat), logic, piping,
// validation, drafts, uploads, captcha, submit and endings. Used by the public page, embeds, the
// builder canvas and theme previews (mode "static": nothing touches the network).
import type { Answers, Ending, FormDefinition, FormField, Respondent } from "#shared/forms/types";
import { DEFAULT_LABELS } from "#shared/forms/types";
import type { Theme } from "#shared/theme/schema";
import { FIELDS, displayAnswer, isInput } from "#shared/forms/fields";
import { interpolate, pickEnding, prefillAnswers, validateAnswers, walk, maxQuizScore, empty } from "#shared/forms/logic";
import { renderMarkdown } from "#shared/forms/markdown";
import FormTheme from "./Theme.vue";
import FieldBlock from "./Field.vue";
import { RUN, type RunCtx } from "./context";

export type RunForm = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  definition: FormDefinition;
  theme: Theme;
  settings: {
    showProgress: boolean;
    allowBack: boolean;
    saveDrafts: boolean;
    captcha: boolean;
    labels: typeof DEFAULT_LABELS;
    confirmation: string;
  };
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
};

const props = withDefaults(
  defineProps<{
    form: RunForm;
    respondent?: Respondent;
    mode?: "live" | "preview" | "static";
    initialAnswers?: Answers | null;
    lockedIds?: string[];
    editing?: boolean;
    url?: Record<string, string>;
    contained?: boolean;
    embedded?: boolean;
    turnstileSiteKey?: string;
    turnstileScriptUrl?: string;
    /** Static previews: what to show. */
    view?: { kind: "welcome" } | { kind: "page"; pageId: string } | { kind: "ending"; endingId: string | null } | null;
    selectedFieldId?: string | null;
    badge?: string | null;
    /** Shown above the first page (e.g. "Signed in as…", "Preview" notices). */
    notice?: string | null;
  }>(),
  { respondent: () => ({ signedIn: false, hca: {} }), mode: "live", initialAnswers: null, lockedIds: () => [], editing: false, url: () => ({}), contained: false, embedded: false, turnstileSiteKey: "", turnstileScriptUrl: "https://challenges.cloudflare.com/turnstile/v0/api.js", view: null, selectedFieldId: null, badge: null, notice: null },
);
const emit = defineEmits<{ submitted: [EndingResult & { responseId: string | null; sent?: unknown }]; selectField: [string]; stageChange: [string] }>();

const def = computed(() => props.form.definition);
const theme = computed(() => props.form.theme);
const labels = computed(() => ({ ...DEFAULT_LABELS, ...(props.form.settings.labels ?? {}) }));
const layout = computed(() => theme.value.layout.mode);
const stepMode = computed(() => layout.value === "focus" || layout.value === "chat");
const isStatic = computed(() => props.mode === "static");

// ---------- answers ----------
const prefill = computed(() => prefillAnswers(def.value, props.respondent, props.url));
const locked = computed(() => new Set([...props.lockedIds, ...prefill.value.locked]));
const answers = ref<Answers>({});
function initAnswers() {
  const a: Answers = { ...prefill.value.answers, ...(props.initialAnswers ?? {}) };
  for (const id of locked.value) if (prefill.value.answers[id] !== undefined) a[id] = prefill.value.answers[id]!;
  answers.value = a;
}
initAnswers();

const w = computed(() => walk(def.value, answers.value, props.respondent, props.url));
const pipe = (text: string | undefined) => interpolate(text, w.value.env);

// ---------- run context for inputs ----------
const files = reactive(new Map()) as RunCtx["files"];
function token() {
  if (!import.meta.client) return "";
  let t = localStorage.getItem("fw_token");
  if (!t || !/^[A-Za-z0-9_-]{20,100}$/.test(t)) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
    localStorage.setItem("fw_token", t);
  }
  return t;
}
function visitor() {
  if (!import.meta.client) return "";
  let v = sessionStorage.getItem("fw_visitor");
  if (!v) {
    v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
    sessionStorage.setItem("fw_visitor", v);
  }
  return v;
}
const headers = () => ({ "x-fw-token": token(), "x-fw-visitor": visitor() });
provide(RUN, reactive({
  slug: computed(() => props.form.slug),
  preview: computed(() => props.mode === "preview"),
  static: isStatic,
  labels,
  keyed: stepMode,
  files,
  headers,
}) as unknown as RunCtx);

// ---------- stage & navigation ----------
type Stage = "welcome" | "form" | "done";
const stage = ref<Stage>(def.value.welcome?.enabled && !props.initialAnswers && !props.editing ? "welcome" : "form");
const pageId = ref<string>(w.value.steps[0]?.page.id ?? def.value.pages[0]?.id ?? "");
const history = ref<string[]>([]);
const cur = ref<string | null>(null); // focus/chat: current field id
const errors = ref<Record<string, string>>({});
const formError = ref<string | null>(null);
const submitting = ref(false);
const result = ref<EndingResult | null>(null);
const dir = ref(1);
watch(stage, (s) => emit("stageChange", s));

// Static previews follow the `view` prop.
watch(
  () => props.view,
  (v) => {
    if (!v) return;
    if (v.kind === "welcome") stage.value = "welcome";
    else if (v.kind === "page") {
      stage.value = "form";
      pageId.value = v.pageId;
    } else stage.value = "done";
  },
  { immediate: true, deep: true },
);

const step = computed(() => {
  if (isStatic.value && props.view?.kind === "page") {
    // Builder: show every field of the chosen page, whatever the logic says.
    const page = def.value.pages.find((p) => p.id === pageId.value) ?? def.value.pages[0];
    return page ? { page, fields: page.fields } : null;
  }
  return w.value.steps.find((s) => s.page.id === pageId.value) ?? w.value.steps[0] ?? null;
});
const stepIdx = computed(() => w.value.steps.findIndex((s) => s.page.id === step.value?.page.id));
const isLastPage = computed(() => stepIdx.value === -1 || stepIdx.value >= w.value.steps.length - 1);
const visibleFields = computed(() => (step.value?.fields ?? []).filter((f) => f.type !== "hidden" || isStatic.value));

// One-at-a-time layouts walk a flat list of every visible block on the path.
const flat = computed(() => w.value.steps.flatMap((s) => s.fields.filter((f) => f.type !== "hidden").map((f) => ({ page: s.page, field: f }))));
const flatIdx = computed(() => {
  const i = flat.value.findIndex((x) => x.field.id === cur.value);
  return i === -1 ? 0 : i;
});
const curItem = computed(() => flat.value[flatIdx.value] ?? null);
watch(
  flat,
  (list) => {
    if (!cur.value || !list.some((x) => x.field.id === cur.value)) cur.value = list[0]?.field.id ?? null;
  },
  { immediate: true },
);

const numbers = computed(() => {
  const out = new Map<string, number>();
  if (!theme.value.layout.questionNumbers) return out;
  let n = 0;
  for (const s of w.value.steps) for (const f of s.fields) if (isInput(f.type) && f.type !== "hidden") out.set(f.id, ++n);
  return out;
});

const progress = computed(() => {
  if (stage.value === "done") return 1;
  if (stage.value === "welcome") return 0;
  if (stepMode.value) return flat.value.length ? flatIdx.value / flat.value.length : 0;
  return w.value.steps.length ? Math.max(0, stepIdx.value) / w.value.steps.length : 0;
});
const progressText = computed(() => (stepMode.value ? `${Math.min(flatIdx.value + 1, flat.value.length)} / ${flat.value.length}` : `${Math.max(1, stepIdx.value + 1)} / ${w.value.steps.length}`));
const showProgress = computed(() => props.form.settings.showProgress && theme.value.progress.kind !== "none" && stage.value === "form" && (stepMode.value ? flat.value.length > 1 : w.value.steps.length > 1));
const stepCount = computed(() => (stepMode.value ? flat.value.length : w.value.steps.length));
const stepNow = computed(() => (stepMode.value ? flatIdx.value : Math.max(0, stepIdx.value)));

function setAnswer(id: string, v: unknown) {
  if (locked.value.has(id)) return;
  answers.value = { ...answers.value, [id]: v as Answers[string] };
  if (errors.value[id]) {
    const { [id]: _drop, ...rest } = errors.value;
    errors.value = rest;
  }
}

function fieldError(f: FormField): string | null {
  if (!isInput(f.type)) return null;
  const v = answers.value[f.id];
  const r = v === undefined ? { value: null } : FIELDS[f.type].validate(v, f, {});
  if ("error" in r) return r.error;
  if (r.value === null && f.required) return f.type === "consent" ? "Tick this to continue" : "This one's required";
  return null;
}

function scrollToTop() {
  if (!import.meta.client) return;
  nextTick(() => {
    const root = document.querySelector(".fw-root.fw-contained") as HTMLElement | null;
    if (props.contained && root) root.scrollTo({ top: 0, behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
function focusError() {
  nextTick(() => {
    const first = Object.keys(errors.value)[0];
    const el = first ? (document.querySelector(`[data-field="${first}"]`) as HTMLElement | null) : null;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    (el?.querySelector("input, textarea, select, button") as HTMLElement | null)?.focus({ preventScroll: true });
  });
}

async function next() {
  if (isStatic.value && props.view) return;
  formError.value = null;
  if (stepMode.value) {
    const item = curItem.value;
    if (!item) return submit();
    const e = fieldError(item.field);
    if (e) {
      errors.value = { ...errors.value, [item.field.id]: e };
      focusError();
      return;
    }
    if (flatIdx.value >= flat.value.length - 1) return submit();
    dir.value = 1;
    const nextItem = flat.value[flatIdx.value + 1]!;
    if (nextItem.page.id !== item.page.id) track("page", nextItem.page.id);
    cur.value = nextItem.field.id;
    return;
  }
  const page = step.value?.page;
  if (!page) return;
  const { errors: errs } = validateAnswers(def.value, answers.value, props.respondent, props.url, {}, page.id);
  errors.value = errs;
  if (Object.keys(errs).length) return focusError();
  if (isLastPage.value) return submit();
  dir.value = 1;
  history.value.push(page.id);
  pageId.value = w.value.steps[stepIdx.value + 1]!.page.id;
  track("page", pageId.value);
  scrollToTop();
}

function back() {
  formError.value = null;
  dir.value = -1;
  if (stepMode.value) {
    if (flatIdx.value > 0) cur.value = flat.value[flatIdx.value - 1]!.field.id;
    else if (def.value.welcome?.enabled) stage.value = "welcome";
    return;
  }
  const prev = history.value.pop();
  if (prev) pageId.value = prev;
  else if (def.value.welcome?.enabled) stage.value = "welcome";
  scrollToTop();
}
/** Static previews of an ending follow edits to it live. */
const shown = computed<EndingResult | null>(() => (isStatic.value && props.view?.kind === "ending" ? staticEnding(props.view.endingId) : result.value));
const canGoBack = computed(() => props.form.settings.allowBack && (stepMode.value ? flatIdx.value > 0 : history.value.length > 0));

function start() {
  stage.value = "form";
  dir.value = 1;
  track("page", pageId.value);
}

// Auto-advance after picking in one-at-a-time layouts.
let advanceTimer: ReturnType<typeof setTimeout> | null = null;
function picked(f: FormField) {
  if (!stepMode.value || f.type === "multi_choice" || f.type === "consent") return;
  if (advanceTimer) clearTimeout(advanceTimer);
  advanceTimer = setTimeout(() => {
    if (curItem.value?.field.id === f.id && !fieldError(f)) next();
  }, 380);
}

// ---------- submit ----------
const captchaToken = ref("");
const website = ref(""); // honeypot

function staticEnding(id: string | null): EndingResult {
  const ending: Ending | null = id ? (def.value.endings?.find((e) => e.id === id) ?? null) : pickEnding(def.value, w.value);
  if (!ending) return { id: null, title: "Thanks!", html: renderMarkdown(props.form.settings.confirmation), image: null, redirectUrl: null, redirectDelay: 0, buttonLabel: null, buttonUrl: null, score: null };
  return {
    id: ending.id,
    title: pipe(ending.title),
    html: renderMarkdown(pipe(ending.body)),
    image: ending.image ?? null,
    redirectUrl: null,
    redirectDelay: 0,
    buttonLabel: ending.buttonLabel ?? null,
    buttonUrl: ending.buttonUrl ?? null,
    score: ending.showScore ? { score: w.value.env.score, max: maxQuizScore(def.value) } : null,
  };
}

async function submit() {
  if (submitting.value) return;
  if (isStatic.value) {
    result.value = staticEnding(null);
    stage.value = "done";
    return;
  }
  if (needsCaptcha.value && !captchaToken.value) {
    formError.value = "Please complete the check that you're human.";
    return;
  }
  submitting.value = true;
  formError.value = null;
  try {
    const res = await $fetch<{ ok: boolean; responseId: string | null; ending: EndingResult | null; sent?: unknown }>(`/api/f/${props.form.slug}/submit${props.mode === "preview" ? "?preview=1" : ""}`, {
      method: "POST",
      headers: headers(),
      body: { answers: answers.value, url: props.url, startedAt: startedAt.value, embedded: props.embedded, captcha: captchaToken.value, edit: props.editing, website: website.value },
    });
    result.value = res.ending ?? staticEnding(null);
    stage.value = "done";
    clearLocal();
    emit("submitted", { ...result.value, responseId: res.responseId, sent: res.sent });
    if (result.value.redirectUrl) scheduleRedirect(result.value.redirectUrl, result.value.redirectDelay);
    scrollToTop();
  } catch (e) {
    const err = e as { data?: { statusMessage?: string; data?: { errors?: Record<string, string> } }; statusMessage?: string };
    const fieldErrors = err.data?.data?.errors;
    if (fieldErrors && Object.keys(fieldErrors).length) {
      errors.value = fieldErrors;
      const firstId = Object.keys(fieldErrors)[0]!;
      if (stepMode.value) cur.value = firstId;
      else {
        const s = w.value.steps.find((st) => st.fields.some((f) => f.id === firstId));
        if (s && s.page.id !== pageId.value) {
          const order = w.value.steps.map((st) => st.page.id);
          history.value = order.slice(0, order.indexOf(s.page.id));
          pageId.value = s.page.id;
        }
      }
      focusError();
    } else formError.value = err.data?.statusMessage ?? err.statusMessage ?? "Couldn't send it. Check your connection and try again.";
    resetCaptcha();
  } finally {
    submitting.value = false;
  }
}

const redirectIn = ref<number | null>(null);
function scheduleRedirect(url: string, delay: number) {
  if (!import.meta.client) return;
  const go = () => {
    if (props.embedded && window.parent !== window) {
      // embed.js moves the whole page; a plain iframe without it just navigates itself.
      window.parent.postMessage({ type: "formwork:redirect", slug: props.form.slug, url }, "*");
      setTimeout(() => (window.location.href = url), 500);
    } else window.location.href = url;
  };
  if (!delay) return go();
  redirectIn.value = delay;
  const t = setInterval(() => {
    redirectIn.value = (redirectIn.value ?? 1) - 1;
    if (redirectIn.value <= 0) {
      clearInterval(t);
      go();
    }
  }, 1000);
}

// ---------- captcha (Cloudflare Turnstile) ----------
const needsCaptcha = computed(() => !isStatic.value && props.mode === "live" && props.form.settings.captcha && !!props.turnstileSiteKey && !props.editing);
const captchaEl = ref<HTMLElement | null>(null);
let widgetId: string | null = null;
type Turnstile = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void };
function resetCaptcha() {
  captchaToken.value = "";
  const ts = (window as unknown as { turnstile?: Turnstile }).turnstile;
  if (widgetId && ts) ts.reset(widgetId);
}
async function mountCaptcha() {
  if (!needsCaptcha.value || !captchaEl.value || widgetId) return;
  const win = window as unknown as { turnstile?: Turnstile };
  if (!win.turnstile) {
    await new Promise<void>((resolve) => {
      const existing = document.querySelector("script[data-turnstile]");
      if (existing) return existing.addEventListener("load", () => resolve());
      const s = document.createElement("script");
      s.src = `${props.turnstileScriptUrl}${props.turnstileScriptUrl.includes("?") ? "&" : "?"}render=explicit`;
      s.async = true;
      s.dataset.turnstile = "1";
      s.onload = () => resolve();
      document.head.appendChild(s);
    });
  }
  if (captchaEl.value && win.turnstile) widgetId = win.turnstile.render(captchaEl.value, { sitekey: props.turnstileSiteKey, callback: (t: string) => (captchaToken.value = t), "expired-callback": () => (captchaToken.value = "") });
}
const onLastStep = computed(() => stage.value === "form" && (stepMode.value ? flatIdx.value >= flat.value.length - 1 : isLastPage.value));
watch(onLastStep, (v) => v && nextTick(mountCaptcha));

// ---------- drafts, local backup, analytics ----------
const startedAt = ref<string | null>(null);
const localKey = computed(() => `fw:${props.form.id}:${props.form.versionId ?? "draft"}`);
const live = computed(() => props.mode === "live" && !props.editing);
let started = false;

function track(kind: "view" | "start" | "page", pageIdArg?: string) {
  if (!live.value || !import.meta.client) return;
  if (kind === "view") {
    const k = `fw_viewed:${props.form.id}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, "1");
  }
  $fetch(`/api/f/${props.form.slug}/event`, { method: "POST", body: { visitorId: visitor(), kind, pageId: pageIdArg ?? null } }).catch(() => {});
}

const saveDraft = debounce(async () => {
  if (!live.value || !props.form.settings.saveDrafts || stage.value !== "form") return;
  await $fetch(`/api/f/${props.form.slug}/draft`, { method: "POST", headers: headers(), body: { answers: answers.value } }).catch(() => {});
}, 1500);

watch(
  answers,
  (a) => {
    if (!import.meta.client || isStatic.value) return;
    const touched = Object.keys(a).some((k) => !prefill.value.answers[k] || a[k] !== prefill.value.answers[k]);
    if (!touched) return;
    if (!started) {
      started = true;
      startedAt.value ??= new Date().toISOString();
      track("start");
    }
    if (live.value) {
      try {
        localStorage.setItem(localKey.value, JSON.stringify({ answers: a, at: Date.now() }));
      } catch {
        /* storage full or disabled */
      }
      saveDraft();
    }
  },
  { deep: true },
);
function clearLocal() {
  try {
    localStorage.removeItem(localKey.value);
  } catch {
    /* ignore */
  }
}

onMounted(() => {
  if (live.value) {
    // No server draft? Pick up a local one from this browser (less than a week old).
    if (!props.initialAnswers) {
      try {
        const saved = JSON.parse(localStorage.getItem(localKey.value) ?? "null") as { answers: Answers; at: number } | null;
        if (saved && Date.now() - saved.at < 7 * 86400_000) {
          answers.value = { ...answers.value, ...saved.answers };
          for (const id of locked.value) if (prefill.value.answers[id] !== undefined) answers.value[id] = prefill.value.answers[id]!;
          started = true;
        }
      } catch {
        /* ignore */
      }
    } else started = true;
    track("view");
    if (stage.value === "form") track("page", pageId.value);
  }
  window.addEventListener("keydown", onKey);
  if (props.embedded) observeHeight();
  nextTick(mountCaptcha);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  resizeObs?.disconnect();
  if (advanceTimer) clearTimeout(advanceTimer);
});

// ---------- keyboard (one-at-a-time layouts) ----------
const fieldRefs = ref<Record<string, { key: (k: string) => void; focus: () => void } | null>>({});
function onKey(e: KeyboardEvent) {
  if (stage.value === "welcome" && e.key === "Enter" && !isStatic.value) {
    e.preventDefault();
    return start();
  }
  if (!stepMode.value || stage.value !== "form" || isStatic.value) return;
  const target = e.target as HTMLElement;
  const typing = target.matches("input:not([type=radio]):not([type=checkbox]):not([type=range]), textarea, select, [contenteditable]");
  if (e.key === "Enter" && !e.shiftKey && !(typing && target.tagName === "TEXTAREA")) {
    if (target.closest(".fw-combo")) return;
    e.preventDefault();
    next();
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
  const f = curItem.value?.field;
  if (f) fieldRefs.value[f.id]?.key(e.key);
}
watch(cur, () => {
  nextTick(() => {
    const f = curItem.value?.field;
    if (f && !isStatic.value && import.meta.client && ["short_text", "long_text", "email", "phone", "url", "number", "github"].includes(f.type)) fieldRefs.value[f.id]?.focus();
  });
});

// ---------- embeds: report height to the parent page ----------
const root = ref<HTMLElement | null>(null);
let resizeObs: ResizeObserver | null = null;
function observeHeight() {
  const el = document.documentElement;
  const send = () => window.parent?.postMessage({ type: "formwork:height", slug: props.form.slug, height: Math.ceil(el.scrollHeight) }, "*");
  resizeObs = new ResizeObserver(send);
  resizeObs.observe(document.body);
  send();
}

// ---------- chat transcript ----------
const transcript = computed(() => flat.value.slice(0, flatIdx.value));
function answerText(f: FormField) {
  const v = answers.value[f.id];
  if (empty(v)) return "Skipped";
  if (f.type === "file" || f.type === "signature") return Array.isArray(v) ? `📎 ${(v as string[]).map((id) => files.get(id)?.name ?? "file").join(", ")}` : "";
  return displayAnswer(f, v, files);
}

const panelImage = computed(() => (stage.value === "welcome" ? def.value.welcome?.image : stage.value === "done" ? shown.value?.image : (stepMode.value ? curItem.value?.page.image : step.value?.page.image)) ?? null);
const panelCaption = computed(() => (stage.value === "welcome" ? null : props.form.title));
const nextLabel = computed(() => {
  if (stepMode.value) return onLastStep.value ? labels.value.submit : (curItem.value?.page.nextLabel && curItem.value && flat.value[flatIdx.value + 1]?.page.id !== curItem.value.page.id ? curItem.value.page.nextLabel : "OK");
  return isLastPage.value ? (props.editing ? "Save changes" : labels.value.submit) : (step.value?.page.nextLabel ?? labels.value.next);
});
const transitionName = computed(() => (theme.value.layout.transition === "none" || isStatic.value ? "" : "fw-step"));
const firstStep = computed(() => (stepMode.value ? flatIdx.value === 0 : stepIdx.value <= 0));
</script>

<template>
  <FormTheme
    :theme="theme"
    :title="form.title"
    :contained="contained"
    :panel-image="panelImage"
    :panel-caption="panelCaption"
    :extra-class="[isStatic && view?.kind === 'page' ? 'fw-builder' : '', embedded ? 'fw-embedded' : '']"
    :style="{ '--fw-dir': dir }"
  >
    <template #top>
      <div v-if="showProgress && theme.progress.position === 'top'" class="fw-progress fw-progress-top" role="progressbar" :aria-valuenow="Math.round(progress * 100)" aria-valuemin="0" aria-valuemax="100">
        <div class="fw-progress-track"><div class="fw-progress-fill" :style="{ width: `${progress * 100}%` }" /></div>
      </div>
    </template>

    <div ref="root" class="fw-step-host">
      <Transition :name="transitionName" mode="out-in">
        <!-- welcome -->
        <section v-if="stage === 'welcome'" key="welcome" class="fw-welcome">
          <img v-if="def.welcome?.image && theme.layout.mode !== 'split'" class="fw-welcome-image" :src="def.welcome.image" alt="" />
          <h1 class="fw-welcome-title">{{ pipe(def.welcome?.title || form.title) }}</h1>
          <div v-if="def.welcome?.body || form.description" class="fw-welcome-body fw-md" v-html="renderMarkdown(pipe(def.welcome?.body || form.description || ''))" />
          <div class="fw-nav">
            <button type="button" class="fw-btn fw-btn-primary" @click="start">{{ def.welcome?.buttonLabel || labels.start }} →</button>
            <span v-if="!isStatic" class="fw-hint">press <b>Enter ↵</b></span>
          </div>
        </section>

        <!-- ending -->
        <section v-else-if="stage === 'done' && shown" key="done" class="fw-ending">
          <img v-if="shown.image && theme.layout.mode !== 'split'" class="fw-ending-image" :src="shown.image" alt="" />
          <div v-else class="fw-ending-icon" aria-hidden="true">✓</div>
          <h1 class="fw-ending-title">{{ shown.title }}</h1>
          <div v-if="shown.html" class="fw-ending-body fw-md" v-html="shown.html" />
          <div v-if="shown.score" class="fw-score">
            <b>{{ shown.score.score }}</b><span>/ {{ shown.score.max }}</span>
          </div>
          <div class="fw-ending-actions">
            <a v-if="shown.buttonUrl" class="fw-btn fw-btn-primary" :href="shown.buttonUrl" target="_blank" rel="noopener">{{ shown.buttonLabel || "Continue" }}</a>
            <slot name="ending-actions" />
          </div>
          <p v-if="redirectIn !== null" class="fw-description" style="margin-top: 16px">Taking you onward in {{ redirectIn }}…</p>
        </section>

        <!-- one question at a time -->
        <section v-else-if="stepMode && layout === 'focus'" :key="`f-${curItem?.field.id}`" class="fw-focus">
          <template v-if="firstStep">
            <slot name="banner" />
            <p v-if="notice" class="fw-banner">{{ notice }}</p>
          </template>
          <template v-if="curItem">
            <span v-if="curItem.page.title" class="fw-focus-count">{{ pipe(curItem.page.title) }}</span>
            <FieldBlock
              :ref="(el) => (fieldRefs[curItem!.field.id] = el as never)"
              :field="curItem.field"
              :model-value="answers[curItem.field.id]"
              :error="errors[curItem.field.id]"
              :locked="locked.has(curItem.field.id)"
              :number="numbers.get(curItem.field.id) ?? null"
              :pipe="pipe"
              :choice-style="curItem.field.choiceStyle ?? null"
              @update:model-value="setAnswer(curItem!.field.id, $event)"
              @picked="picked(curItem!.field)"
              @enter="next"
            />
          </template>
          <div v-else class="fw-description">This form has no questions yet.</div>
          <div v-if="onLastStep && needsCaptcha" ref="captchaEl" style="margin-top: 20px" />
          <p v-if="formError" class="fw-error" role="alert" style="margin-top: 16px">{{ formError }}</p>
          <div class="fw-nav">
            <button type="button" class="fw-btn fw-btn-primary" :disabled="submitting" @click="next">
              <span v-if="submitting" class="fw-spin" />{{ nextLabel }}{{ onLastStep ? "" : " ✓" }}
            </button>
            <span v-if="!isStatic && curItem?.field.type !== 'long_text'" class="fw-hint">press <b>Enter ↵</b></span>
          </div>
        </section>

        <!-- chat -->
        <section v-else-if="stepMode && layout === 'chat'" key="chat" class="fw-chat">
          <slot name="banner" />
          <div class="fw-bubble fw-bubble-q">
            <strong>{{ form.title }}</strong>
            <div v-if="form.description" class="fw-md" style="margin-top: 4px" v-html="renderMarkdown(pipe(form.description))" />
          </div>
          <template v-for="item in transcript" :key="item.field.id">
            <div class="fw-bubble fw-bubble-q fw-md" v-html="renderMarkdown(pipe(item.field.label))" />
            <div v-if="isInput(item.field.type)" class="fw-bubble fw-bubble-a">
              {{ answerText(item.field) }}<button type="button" @click="cur = item.field.id">Edit</button>
            </div>
          </template>
          <template v-if="curItem">
            <div class="fw-bubble fw-bubble-q">
              <span class="fw-md" v-html="renderMarkdown(pipe(curItem.field.label))" /><span v-if="curItem.field.required" class="fw-required">*</span>
              <div v-if="curItem.field.help" class="fw-help fw-md" v-html="renderMarkdown(pipe(curItem.field.help))" />
            </div>
            <div class="fw-chat-composer">
              <FieldBlock
                v-if="isInput(curItem.field.type)"
                :ref="(el) => (fieldRefs[curItem!.field.id] = el as never)"
                :field="curItem.field"
                :model-value="answers[curItem.field.id]"
                :error="errors[curItem.field.id]"
                :locked="locked.has(curItem.field.id)"
                :pipe="pipe"
                @update:model-value="setAnswer(curItem!.field.id, $event)"
                @picked="picked(curItem!.field)"
                @enter="next"
              />
              <div v-if="onLastStep && needsCaptcha" ref="captchaEl" style="margin-top: 14px" />
              <p v-if="formError" class="fw-error" role="alert">{{ formError }}</p>
              <div class="fw-nav" style="margin-top: 14px">
                <button v-if="canGoBack" type="button" class="fw-btn fw-btn-secondary" @click="back">{{ labels.back }}</button>
                <button type="button" class="fw-btn fw-btn-primary" :disabled="submitting" @click="next"><span v-if="submitting" class="fw-spin" />{{ onLastStep ? labels.submit : isInput(curItem.field.type) ? "Send" : "Continue" }}</button>
              </div>
            </div>
          </template>
        </section>

        <!-- classic / split / minimal: a page at a time -->
        <section v-else :key="`p-${step?.page.id}`" class="fw-page">
          <template v-if="firstStep">
            <slot name="banner" />
            <p v-if="notice" class="fw-banner">{{ notice }}</p>
            <header class="fw-header">
              <h1 class="fw-title">{{ form.title }}</h1>
              <div v-if="form.description" class="fw-description fw-md" v-html="renderMarkdown(pipe(form.description))" />
            </header>
          </template>
          <div v-if="showProgress && theme.progress.position === 'card'" class="fw-progress fw-progress-card">
            <template v-if="theme.progress.kind === 'steps'"><div class="fw-steps"><span v-for="i in stepCount" :key="i" :class="{ on: i - 1 <= stepNow }" /></div></template>
            <template v-else-if="theme.progress.kind === 'dots'"><div class="fw-dots"><span v-for="i in stepCount" :key="i" :class="{ on: i - 1 <= stepNow }" /></div></template>
            <template v-else-if="theme.progress.kind === 'fraction'"><span>{{ progressText }}</span></template>
            <template v-else><div class="fw-progress-track"><div class="fw-progress-fill" :style="{ width: `${progress * 100}%` }" /></div><span>{{ Math.round(progress * 100) }}%</span></template>
          </div>
          <img v-if="step?.page.image" class="fw-page-image" :src="step.page.image" alt="" />
          <div v-if="step?.page.title || step?.page.description" class="fw-page-head">
            <h2 v-if="step?.page.title" class="fw-page-title">{{ pipe(step.page.title) }}</h2>
            <div v-if="step?.page.description" class="fw-page-desc fw-md" v-html="renderMarkdown(pipe(step.page.description))" />
          </div>
          <div class="fw-fields">
            <template v-for="f in visibleFields" :key="f.id">
              <div
                v-if="isStatic && view?.kind === 'page'"
                class="fw-field"
                :class="[f.width ? `fw-w-${f.width}` : '', { 'fw-selected': selectedFieldId === f.id, 'fw-conditional': f.showIf?.conditions?.length, 'fw-hidden-type': f.type === 'hidden' }]"
                @click.stop="emit('selectField', f.id)"
              >
                <FieldBlock :field="{ ...f, width: undefined }" :model-value="answers[f.id]" :error="null" :locked="locked.has(f.id)" :number="numbers.get(f.id) ?? null" :pipe="pipe" @update:model-value="setAnswer(f.id, $event)" />
                <div v-if="f.type === 'hidden'" class="fw-help">Hidden field · {{ f.prefill?.source === "hca" ? `from Hack Club: ${f.prefill.value}` : f.prefill?.source === "url" ? `from the link: ?${f.prefill.value}=` : "fixed value" }}</div>
              </div>
              <FieldBlock
                v-else
                :field="f"
                :model-value="answers[f.id]"
                :error="errors[f.id]"
                :locked="locked.has(f.id)"
                :number="numbers.get(f.id) ?? null"
                :pipe="pipe"
                @update:model-value="setAnswer(f.id, $event)"
                @blur="errors[f.id] && (errors = { ...errors, [f.id]: fieldError(f) ?? '' })"
              />
            </template>
          </div>
          <div v-if="isLastPage && needsCaptcha" ref="captchaEl" style="margin-top: 20px" />
          <div class="fw-honeypot" aria-hidden="true"><label>Website <input v-model="website" tabindex="-1" autocomplete="off" /></label></div>
          <p v-if="formError" class="fw-error" role="alert" style="margin-top: 16px">{{ formError }}</p>
          <div class="fw-nav">
            <button v-if="canGoBack" type="button" class="fw-btn fw-btn-secondary" @click="back">{{ labels.back }}</button>
            <button type="button" class="fw-btn fw-btn-primary" :disabled="submitting" @click="next">
              <span v-if="submitting" class="fw-spin" />{{ nextLabel }}
            </button>
          </div>
          <div v-if="showProgress && theme.progress.position === 'bottom'" class="fw-progress fw-progress-bottom">
            <div class="fw-progress-track"><div class="fw-progress-fill" :style="{ width: `${progress * 100}%` }" /></div>
            <span>{{ progressText }}</span>
          </div>
        </section>
      </Transition>
    </div>

    <template #after>
      <div v-if="stepMode && stage === 'form' && !isStatic" class="fw-focus-arrows">
        <button type="button" aria-label="Previous question" :disabled="!canGoBack" @click="back">↑</button>
        <button type="button" aria-label="Next question" @click="next">↓</button>
      </div>
      <div v-if="badge && !theme.branding.hideBadge" class="fw-badge">
        <a href="/" target="_blank" rel="noopener">Made with {{ badge }}</a>
      </div>
    </template>
  </FormTheme>
</template>
