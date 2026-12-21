<script setup lang="ts">
// Everything at /f/:slug (and /embed/:slug): sign-in and password gates, "you already sent this"
// with edit / withdraw / send another, Hack Club scope prompts, preview notices and the form itself.
import type { Answers, Respondent } from "#shared/forms/types";
import { displayAnswer, isInput } from "#shared/forms/fields";
import { walk } from "#shared/forms/logic";
import { renderMarkdown } from "#shared/forms/markdown";
import type { RunForm, EndingResult } from "./Run.vue";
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
const notice = computed(() => {
  if (!data.value) return null;
  if (data.value.preview) return "Preview of your latest edits. Responses sent from here aren't saved.";
  if (editing.value) return "You're editing the response you already sent.";
  return null;
});
</script>

<template>
  <div v-if="error || !data" class="fw-missing">
    <div>
      <h1>{{ error?.statusCode === 404 ? "This form doesn't exist" : "Couldn't load this form" }}</h1>
      <p>{{ error?.statusCode === 404 ? "Check the link, or ask whoever sent it to you." : "Try reloading the page." }}</p>
    </div>
  </div>

  <!-- gates -->
  <FormTheme v-else-if="data.gate" :theme="data.form.theme" :title="data.form.title">
    <div class="fw-gate">
      <template v-if="data.gate.reason === 'signin'">
        <div class="fw-gate-icon" aria-hidden="true">👋</div>
        <h1 class="fw-title">{{ data.form.title }}</h1>
        <p class="fw-description">{{ data.gate.message }}</p>
        <button class="fw-btn fw-btn-primary fw-hca-btn" @click="signIn(data.gate.scopes ?? [])">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="currentColor" opacity=".2" /><path d="M7 5h3v5.2c.8-.9 2-1.4 3.3-1.4 2.6 0 4.2 1.8 4.2 4.7V19h-3v-5.1c0-1.5-.8-2.4-2.1-2.4-1.4 0-2.4 1-2.4 2.6V19H7z" fill="currentColor" /></svg>
          Continue with Hack Club
        </button>
      </template>
      <template v-else-if="data.gate.reason === 'password'">
        <div class="fw-gate-icon" aria-hidden="true">🔒</div>
        <h1 class="fw-title">{{ data.form.title }}</h1>
        <p class="fw-description">{{ data.gate.message }}</p>
        <form style="max-width: 320px; margin: 18px auto 0; display: grid; gap: 10px" @submit.prevent="unlock">
          <input v-model="password" class="fw-input" type="password" placeholder="Password" aria-label="Password" autofocus />
          <p v-if="pwError" class="fw-error" style="justify-content: center">{{ pwError }}</p>
          <button class="fw-btn fw-btn-primary" :disabled="unlocking || !password">Unlock</button>
        </form>
      </template>
      <template v-else>
        <div class="fw-gate-icon" aria-hidden="true">{{ ["closed", "full", "archived"].includes(data.gate.reason) ? "🌙" : data.gate.reason === "upcoming" ? "⏳" : "🚫" }}</div>
        <h1 class="fw-title">{{ data.form.title }}</h1>
        <div class="fw-description fw-md" v-html="renderMarkdown(data.gate.message)" />
        <p v-if="data.user" class="fw-description" style="font-size: 0.85em; margin-top: 18px">Signed in as {{ data.user.name ?? data.user.email }}</p>
      </template>
    </div>
  </FormTheme>

  <!-- already sent -->
  <FormTheme v-else-if="showStatus && data.sent" :theme="data.form.theme" :title="data.form.title">
    <header class="fw-header">
      <h1 class="fw-title">{{ data.form.title }}</h1>
    </header>
    <div class="fw-status-card">
      <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap">
        <span class="fw-status-pill" :data-status="data.sent.status">{{ data.sent.statusLabel }}</span>
        <ClientOnly><span v-if="data.sent.submittedAt" class="fw-description" style="margin: 0; font-size: 0.88em">Sent {{ new Date(data.sent.submittedAt).toLocaleString() }}</span></ClientOnly>
      </div>
      <p style="margin: 10px 0 0">
        <template v-if="!data.form.settings.reviewable">{{ data.form.settings.confirmation }}</template>
        <template v-else-if="data.sent.status === 'submitted'">We got it. Someone will look at it soon.</template>
        <template v-else-if="data.sent.status === 'in_review'">Someone is looking at it now.</template>
        <template v-else-if="data.sent.status === 'needs_info'">We need a little more from you. Update your answers and send it back.</template>
        <template v-else-if="data.sent.status === 'accepted'">You're in! 🎉</template>
        <template v-else-if="data.sent.status === 'rejected'">It wasn't accepted this time.</template>
        <template v-else-if="data.sent.status === 'withdrawn'">You withdrew this response.</template>
      </p>
      <blockquote v-if="data.sent.decisionNote" class="fw-note">{{ data.sent.decisionNote }}</blockquote>
      <div class="fw-ending-actions" style="margin-top: 16px">
        <NuxtLink v-if="data.sent.canEdit" class="fw-btn" :class="data.sent.status === 'needs_info' ? 'fw-btn-primary' : 'fw-btn-secondary'" :to="{ query: { ...route.query, edit: '1' } }">
          {{ data.sent.status === "needs_info" ? "Update your answers" : "Edit your answers" }}
        </NuxtLink>
        <NuxtLink v-if="data.sent.canSendAnother" class="fw-btn fw-btn-secondary" :to="{ query: { ...route.query, new: '1' } }">Send another</NuxtLink>
        <button v-if="data.sent.canWithdraw" class="fw-btn fw-btn-secondary" :disabled="withdrawing" @click="withdraw">Withdraw</button>
      </div>
    </div>
    <dl v-if="sentAnswers.length" class="fw-answers">
      <div v-for="a in sentAnswers" :key="a.id">
        <dt>{{ a.label }}</dt>
        <dd>{{ a.value }}</dd>
      </div>
    </dl>
  </FormTheme>

  <!-- the form -->
  <FormRun
    v-else
    :key="runKey"
    :form="data.form"
    :respondent="data.respondent"
    :mode="data.preview ? 'preview' : 'live'"
    :initial-answers="initialAnswers"
    :locked-ids="data.lockedPrefill"
    :editing="editing"
    :url="url"
    :embedded="embedded"
    :turnstile-site-key="data.turnstileSiteKey"
    :turnstile-script-url="data.turnstileScriptUrl"
    :badge="embedded ? null : data.appName"
    :notice="notice"
    @submitted="onSubmitted"
  >
    <template #banner>
      <div v-if="data.missingScopes.length" class="fw-banner">
        <span style="flex: 1">Fill in your {{ data.scopeLabels.join(", ").toLowerCase() }} from your Hack Club account?</span>
        <button class="fw-btn fw-btn-secondary" @click="signIn(data.missingScopes)">Share from Hack Club</button>
      </div>
      <div v-else-if="data.user && data.form.settings.access === 'signed_in' && !embedded" class="fw-banner" style="justify-content: space-between">
        <span>Signed in as <b>{{ data.user.name ?? data.user.email }}</b></span>
      </div>
    </template>
    <template #ending-actions>
      <NuxtLink v-if="lastSent?.canEdit" class="fw-btn fw-btn-secondary" :to="{ query: { ...route.query, edit: '1' } }" @click="justSent = false">Edit your response</NuxtLink>
      <a v-if="lastSent?.canSendAnother && !data.preview" class="fw-btn fw-btn-secondary" :href="`${route.path}?new=1`">Send another</a>
      <a v-if="data.preview" class="fw-btn fw-btn-secondary" :href="route.fullPath">Start over</a>
    </template>
  </FormRun>
</template>

<style>
.fw-missing {
  min-height: 100vh;
  display: grid;
  place-items: center;
  text-align: center;
  padding: 24px;
  font-family: system-ui, sans-serif;
}
.fw-missing h1 {
  font-size: 22px;
  margin-bottom: 8px;
}
.fw-missing p {
  color: #6b7280;
}
html.fw-html,
html.fw-html body {
  background: transparent;
}
</style>
