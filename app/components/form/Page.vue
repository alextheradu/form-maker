<script setup lang="ts">
// /f/:slug and /embed/:slug: sign-in and password gates, the status of a response that was already
// sent, and the form itself.
import type { Answers, Respondent } from "#shared/forms/types";
import { displayAnswer, isInput } from "#shared/forms/fields";
import { walk } from "#shared/forms/logic";
import { renderMarkdown } from "#shared/forms/markdown";
import type { RunForm, EndingResult } from "./Run.vue";
import FormHeader from "./Header.vue";
import FormRun from "./Run.vue";
import FormTheme from "./Theme.vue";

const props = defineProps<{ slug: string; embedded?: boolean }>();
const route = useRoute();

type Gate = { reason: string; message: string; scopes?: string[] };
type Sent = { id: string; status: string; statusLabel: string; answers: Answers; submittedAt: string | null; decisionNote: string | null; canEdit: boolean; canWithdraw: boolean; canSendAnother: boolean };
type Payload = {
  form: RunForm & { settings: RunForm["settings"] & { access: string; oneResponse: boolean; reviewable: boolean; seo: { title: string; description: string; image: string; noindex: boolean }; closedMessage: string } };
  preview: boolean;
  canManage: boolean;
  gate: Gate | null;
  user: { name: string | null; email: string | null } | null;
  respondent: Respondent;
  lockedPrefill: string[];
  missingScopes: string[];
  scopeLabels: string[];
  sent: Sent | null;
  draft: { id: string; answers: Answers; updatedAt: string } | null;
  turnstileSiteKey: string;
  turnstileScriptUrl: string;
  appName: string;
};

const preview = computed(() => route.query.preview === "1");
const tokenHeader = (): Record<string, string> => {
  if (!import.meta.client) return {};
  const t = localStorage.getItem("fw_token");
  return t ? { "x-fw-token": t } : {};
};
const { data, error, refresh } = await useFetch<Payload>(() => `/api/f/${props.slug}`, {
  query: computed(() => (preview.value ? { preview: "1" } : {})),
  headers: computed<Record<string, string>>(() => ({ ...(useRequestHeaders(["cookie"]) as Record<string, string>), ...tokenHeader() })),
  key: `form-${props.slug}-${preview.value}`,
});
// Anonymous drafts and sent responses are tied to a token in this browser, which the server
// render can't see: ask again from the browser.
onMounted(() => {
  if (data.value && !data.value.user && localStorage.getItem("fw_token")) refresh();
});

const url = computed(() => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(route.query)) if (typeof v === "string" && !["preview", "edit", "new"].includes(k)) out[k] = v;
  return out;
});
const editing = computed(() => route.query.edit === "1" && !!data.value?.sent?.canEdit);
const fresh = computed(() => route.query.new === "1" && !!data.value?.sent?.canSendAnother);
const showStatus = computed(() => !!data.value?.sent && !editing.value && !fresh.value && !justSent.value);
const justSent = ref(false);
const initialAnswers = computed<Answers | null>(() => {
  if (!data.value) return null;
  if (editing.value) return data.value.sent!.answers;
  if (!fresh.value && data.value.draft) return data.value.draft.answers;
  return null;
});
const runKey = computed(() => `${editing.value}-${fresh.value}-${data.value?.draft?.id ?? ""}-${data.value?.form.versionId ?? ""}`);

const title = computed(() => data.value?.form.settings.seo?.title || data.value?.form.title || "Form");
useSeoMeta({
  title,
  ogTitle: title,
  description: () => data.value?.form.settings.seo?.description || data.value?.form.description || undefined,
  ogDescription: () => data.value?.form.settings.seo?.description || data.value?.form.description || undefined,
  ogImage: () => data.value?.form.settings.seo?.image || undefined,
  robots: () => (data.value?.form.settings.seo?.noindex || preview.value || props.embedded ? "noindex, nofollow" : undefined),
});
useHead({ titleTemplate: (t) => t ?? "Form", htmlAttrs: { class: "fw-html" } });

// ---------- gates ----------
const password = ref("");
const pwError = ref<string | null>(null);
const unlocking = ref(false);
async function unlock() {
  unlocking.value = true;
  pwError.value = null;
  try {
    await $fetch(`/api/f/${props.slug}/unlock`, { method: "POST", body: { password: password.value } });
    await refresh();
  } catch (e) {
    pwError.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? "That didn't work";
  } finally {
    unlocking.value = false;
  }
}
const here = computed(() => route.fullPath);
function signIn(scopes: string[] = []) {
  const href = loginUrl(props.embedded ? route.fullPath.replace(/^\/embed\//, "/f/") : here.value, scopes);
  if (props.embedded) window.open(href, "_blank", "noopener");
  else window.location.href = href;
}

// ---------- after sending ----------
const withdrawing = ref(false);
async function withdraw() {
  if (!confirm("Withdraw your response? Organizers will see that you withdrew it.")) return;
  withdrawing.value = true;
  try {
    await $fetch(`/api/f/${props.slug}/withdraw`, { method: "POST", headers: tokenHeader() });
    await refresh();
  } finally {
    withdrawing.value = false;
  }
}
const lastSent = ref<Sent | null>(null);
function onSubmitted(r: EndingResult & { responseId: string | null; sent?: unknown }) {
  justSent.value = true;
  if (r.sent) lastSent.value = r.sent as Sent;
}
const sentAnswers = computed(() => {
  const d = data.value;
  if (!d?.sent) return [];
  const w = walk(d.form.definition, d.sent.answers, d.respondent, url.value);
  return w.steps.flatMap((s) => s.fields).filter((f) => isInput(f.type) && f.type !== "hidden" && d.sent!.answers[f.id] !== undefined).map((f) => ({ id: f.id, label: f.label, value: displayAnswer(f, d.sent!.answers[f.id]) }));
});
const STATUS_TEXT: Record<string, string> = {
  submitted: "We got your response and will look at it soon.",
  in_review: "Someone is looking at your response now.",
  needs_info: "We need a little more from you. Update your answers and send them again.",
  accepted: "Your response was accepted.",
  rejected: "Your response wasn't accepted this time.",
  withdrawn: "You withdrew this response.",
};
const GATE_ICONS: Record<string, string> = { signin: "i-lucide-user-round", password: "i-lucide-lock", upcoming: "i-lucide-calendar-clock" };
</script>

<template>
  <main v-if="error || !data" class="min-h-dvh grid place-items-center p-6 text-center">
    <div>
      <h1 class="text-xl font-semibold">{{ error?.statusCode === 404 ? "This form doesn't exist" : "Couldn't load this form" }}</h1>
      <p class="mt-2 text-muted">{{ error?.statusCode === 404 ? "Check the link, or ask whoever sent it to you." : "Try reloading the page." }}</p>
    </div>
  </main>

  <FormTheme v-else-if="data.gate" :theme="data.form.theme" :title="data.form.title">
    <section class="fw-gate">
      <UIcon class="fw-gate-icon" :name="GATE_ICONS[data.gate.reason] ?? 'i-lucide-circle-slash'" />
      <h1 class="fw-title">{{ data.form.title }}</h1>
      <div class="fw-description fw-md" v-html="renderMarkdown(data.gate.message)" />
      <button v-if="data.gate.reason === 'signin'" type="button" class="fw-btn fw-btn-primary" @click="signIn(data.gate.scopes ?? [])">Continue with Hack Club</button>
      <form v-else-if="data.gate.reason === 'password'" class="fw-gate-form" @submit.prevent="unlock">
        <input v-model="password" class="fw-input" type="password" placeholder="Password" aria-label="Password" autocomplete="off" autofocus />
        <button class="fw-btn fw-btn-primary" :disabled="unlocking || !password">Continue</button>
        <p v-if="pwError" class="fw-error" role="alert">{{ pwError }}</p>
      </form>
      <p v-else-if="data.user" class="fw-help">Signed in as {{ data.user.name ?? data.user.email }}</p>
    </section>
  </FormTheme>

  <FormTheme v-else-if="showStatus && data.sent" :theme="data.form.theme" :title="data.form.title">
    <FormHeader><h1 class="fw-title">{{ data.form.title }}</h1></FormHeader>
    <section class="fw-status">
      <p class="fw-status-line">
        <span class="fw-status-pill" :data-status="data.sent.status">{{ data.sent.statusLabel }}</span>
        <ClientOnly><span v-if="data.sent.submittedAt" class="fw-help">{{ fmtDateTime(data.sent.submittedAt) }}</span></ClientOnly>
      </p>
      <p>{{ data.form.settings.reviewable ? STATUS_TEXT[data.sent.status] : data.form.settings.confirmation }}</p>
      <blockquote v-if="data.sent.decisionNote" class="fw-note">{{ data.sent.decisionNote }}</blockquote>
      <div class="fw-ending-actions">
        <NuxtLink v-if="data.sent.canEdit" class="fw-btn" :class="data.sent.status === 'needs_info' ? 'fw-btn-primary' : 'fw-btn-secondary'" :to="{ query: { ...route.query, edit: '1' } }">Edit your answers</NuxtLink>
        <NuxtLink v-if="data.sent.canSendAnother" class="fw-btn fw-btn-secondary" :to="{ query: { ...route.query, new: '1' } }">Send another response</NuxtLink>
        <button v-if="data.sent.canWithdraw" type="button" class="fw-btn fw-btn-secondary" :disabled="withdrawing" @click="withdraw">Withdraw</button>
      </div>
    </section>
    <div v-if="sentAnswers.length" class="fw-review">
      <dl>
        <div v-for="a in sentAnswers" :key="a.id">
          <dt>{{ a.label }}</dt>
          <dd>{{ a.value }}</dd>
        </div>
      </dl>
    </div>
  </FormTheme>

  <template v-else>
    <div v-if="data.preview" class="fw-preview-bar">Preview. Responses sent from here aren't saved.</div>
    <FormRun
      :key="runKey"
      :form="data.form"
      :respondent="data.respondent"
      :preview="data.preview"
      :initial-answers="initialAnswers"
      :locked-ids="data.lockedPrefill"
      :editing="editing"
      :url="url"
      :embedded="embedded"
      :turnstile-site-key="data.turnstileSiteKey"
      :turnstile-script-url="data.turnstileScriptUrl"
      :badge="embedded ? null : data.appName"
      @submitted="onSubmitted"
    >
      <template #banner>
        <div v-if="data.missingScopes.length" class="fw-callout tone-info fw-account">
          <span class="fw-callout-body">Fill in your {{ data.scopeLabels.join(", ").toLowerCase() }} from your Hack Club account</span>
          <button type="button" class="fw-link-btn" @click="signIn(data.missingScopes)">Allow</button>
        </div>
        <p v-else-if="data.user && data.form.settings.access === 'signed_in' && !embedded" class="fw-help fw-account">Signed in as {{ data.user.name ?? data.user.email }}</p>
      </template>
      <template #ending-actions>
        <NuxtLink v-if="lastSent?.canEdit" class="fw-btn fw-btn-secondary" :to="{ query: { ...route.query, edit: '1' } }" @click="justSent = false">Edit your response</NuxtLink>
        <a v-if="lastSent?.canSendAnother && !data.preview" class="fw-btn fw-btn-secondary" :href="`${route.path}?new=1`">Send another response</a>
        <a v-if="data.preview" class="fw-btn fw-btn-secondary" :href="route.fullPath">Start over</a>
      </template>
    </FormRun>
  </template>
</template>
