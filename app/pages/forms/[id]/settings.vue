<script setup lang="ts">
// Settings apply straight away (no publish step), except the questions and design.
import type { FormSettings, MemberRole, MessageKind, WebhookEvent } from "#shared/forms/types";
import { DEFAULT_LABELS, MEMBER_ROLES, ROLE_LABEL, WEBHOOK_EVENTS } from "#shared/forms/types";
import { MESSAGE_KINDS, MESSAGE_LABEL, PLACEHOLDERS, PRESETS as MESSAGE_PRESETS, defaultMessage, renderMessage } from "#shared/forms/messages";
import { newId } from "#shared/forms/fields";
import { allFields } from "#shared/forms/logic";
import type { AdminData } from "~/composables/useFormAdmin";

const ctx = useFormAdmin();
const { form, data, can } = ctx;
const { confirm } = useConfirm();
const toast = useToast();
const s = computed(() => form.value!.settings);
const integrations = computed(() => data.value!.integrations);
const SECTIONS = [
  ["access", "Access"],
  ["responses", "Responses"],
  ["reviewing", "Reviewing"],
  ["notifications", "Notifications"],
  ["webhooks", "Webhooks"],
  ["text", "Text and labels"],
  ["seo", "Link preview"],
  ["team", "Collaborators"],
  ["danger", "Danger zone"],
] as const;

// ---------- lists edited as text ----------
const listModel = (key: "allowlist" | "notifyEmails" | "acceptSlackChannels") =>
  computed({
    get: () => s.value[key].join("\n"),
    set: (v: string) => {
      s.value[key] = [...new Set(v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean).map((x) => (key === "acceptSlackChannels" ? x.toUpperCase() : x.toLowerCase())))];
    },
  });
const allowlist = listModel("allowlist");
const notifyEmails = listModel("notifyEmails");
const channels = listModel("acceptSlackChannels");
const badChannels = computed(() => s.value.acceptSlackChannels.filter((c) => !/^[CG][A-Z0-9]{8,12}$/.test(c)));

// ---------- schedule ----------
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

// ---------- password ----------
const newPassword = ref("");
const pwBusy = ref(false);
async function setPassword(pw: string | null) {
  pwBusy.value = true;
  try {
    const res = await api<{ hasPassword: boolean }>(`/api/forms/${ctx.id}/password`, { method: "POST", body: { password: pw } });
    form.value!.hasPassword = res.hasPassword;
    newPassword.value = "";
    toast.success(res.hasPassword ? "Password set" : "Password removed");
  } finally {
    pwBusy.value = false;
  }
}

// ---------- messages ----------
function messageFor(k: MessageKind) {
  return s.value.messages[k] ?? defaultMessage(k);
}
function presetKey(k: MessageKind) {
  const cur = s.value.messages[k];
  if (!cur) return MESSAGE_PRESETS[k][0]!.key;
  return MESSAGE_PRESETS[k].find((p) => p.text === cur)?.key ?? "custom";
}
function pickPreset(k: MessageKind, key: string) {
  if (key === "custom") {
    s.value.messages = { ...s.value.messages, [k]: messageFor(k) };
    return;
  }
  const p = MESSAGE_PRESETS[k].find((x) => x.key === key)!;
  const next = { ...s.value.messages };
  if (p.key === MESSAGE_PRESETS[k][0]!.key) delete next[k];
  else next[k] = p.text;
  s.value.messages = next;
}
function setMessage(k: MessageKind, text: string) {
  s.value.messages = { ...s.value.messages, [k]: text };
}
const previewMessage = (k: MessageKind) =>
  renderMessage(messageFor(k), { name: "Orpheus Dino", form: form.value!.title, reviewerSlackId: null, reviewerName: data.value!.me.name ?? "Ada", note: k === "received" ? null : "Love the project, nice work on the README!", link: data.value!.url })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const emailFields = computed(() => allFields(form.value!.definition).filter((f) => f.type === "email"));

// ---------- webhooks ----------
function addWebhook() {
  s.value.webhooks = [...s.value.webhooks, { id: newId("w_"), url: "", events: ["response.submitted"], enabled: true }];
}
function toggleEvent(i: number, ev: WebhookEvent) {
  const w = s.value.webhooks[i]!;
  w.events = w.events.includes(ev) ? w.events.filter((e) => e !== ev) : [...w.events, ev];
}
const testing = ref<string | null>(null);
const testResult = ref<Record<string, { ok: boolean; status: number | null; error: string | null }>>({});
async function testWebhook(i: number) {
  const w = s.value.webhooks[i]!;
  testing.value = w.id;
  try {
    testResult.value[w.id] = await api(`/api/forms/${ctx.id}/webhooks/test`, { method: "POST", body: { url: w.url, secret: w.secret } });
    loadDeliveries();
  } finally {
    testing.value = null;
  }
}
type Delivery = { id: string; url: string; event: string; status: number | null; ok: boolean; error: string | null; durationMs: number | null; createdAt: string };
const deliveries = ref<Delivery[]>([]);
const loadDeliveries = async () => (deliveries.value = await api<Delivery[]>(`/api/forms/${ctx.id}/webhooks/deliveries`, { toast: false }).catch(() => []));
onMounted(loadDeliveries);
const secretFor = (i: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  s.value.webhooks[i]!.secret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

// ---------- collaborators ----------
const who = ref("");
const role = ref<MemberRole>("reviewer");
const adding = ref(false);
async function addMember() {
  adding.value = true;
  try {
    const res = await api<{ member: AdminData["members"][number] }>(`/api/forms/${ctx.id}/members`, { method: "POST", body: { who: who.value, role: role.value } });
    const list = data.value!.members.filter((m) => m.email !== res.member.email);
    data.value!.members = [...list, res.member];
    who.value = "";
    toast.success(res.member.userId ? `Added ${res.member.name ?? res.member.email}` : `Invited ${res.member.email}. They get access when they sign in.`);
  } finally {
    adding.value = false;
  }
}
async function changeRole(email: string, r: MemberRole) {
  await api(`/api/forms/${ctx.id}/members`, { method: "POST", body: { who: email, role: r } });
  const m = data.value!.members.find((x) => x.email === email);
  if (m) m.role = r;
}
async function removeMember(email: string) {
  const self = email === data.value!.me.email?.toLowerCase();
  if (!(await confirm({ title: self ? "Leave this form?" : `Remove ${email}?`, body: self ? "You'll lose access to it." : undefined, confirm: self ? "Leave" : "Remove", danger: true }))) return;
  await api(`/api/forms/${ctx.id}/members?email=${encodeURIComponent(email)}`, { method: "DELETE" });
  if (self) return navigateTo("/dashboard");
  data.value!.members = data.value!.members.filter((m) => m.email !== email);
}
async function transfer() {
  const email = await confirm({ title: "Transfer ownership", body: "They become the owner; you stay on as an editor. They need to have signed in here at least once.", confirm: "Transfer", danger: true, input: { label: "Their email", placeholder: "name@example.com" } });
  if (typeof email !== "string" || !email.trim()) return;
  await ctx.flush();
  await api(`/api/forms/${ctx.id}/transfer`, { method: "POST", body: { email: email.trim() } });
  toast.success("Ownership transferred");
  await ctx.load();
}

// ---------- danger zone ----------
async function archive() {
  if (form.value!.status === "archived") {
    await ctx.setStatus("closed");
    toast.success("Restored. It's closed until you reopen it.");
    return;
  }
  if (await confirm({ title: "Archive this form?", body: "It stops taking responses and moves out of your main list. Responses are kept.", confirm: "Archive" })) {
    await ctx.setStatus("archived");
    toast.success("Archived");
  }
}
async function remove() {
  const total = Object.entries(data.value!.counts).filter(([k]) => k !== "draft").reduce((a, [, n]) => a + n, 0);
  if (total && can("owner")) {
    const typed = await confirm({
      title: "Delete this form and its responses?",
      body: `It has ${total} response${total === 1 ? "" : "s"}. They, their uploads and the form are deleted for good. Type the form's title to confirm.`,
      confirm: "Delete everything",
      danger: true,
      input: { label: "Form title", placeholder: form.value!.title },
    });
    if (typed !== form.value!.title) {
      if (typeof typed === "string") toast.error("The title didn't match");
      return;
    }
    await api(`/api/forms/${ctx.id}?force=1`, { method: "DELETE" });
    toast.success("Deleted");
    return navigateTo("/dashboard");
  }
  if (!(await confirm({ title: "Delete this form?", body: total ? "It has responses, so it'll be archived instead (only the owner can delete it for good)." : "This can't be undone.", confirm: "Delete", danger: true }))) return;
  const res = await api<{ archived?: boolean }>(`/api/forms/${ctx.id}`, { method: "DELETE" });
  if (res.archived) {
    toast.info("It has responses, so it was archived instead");
    form.value!.status = "archived";
    return;
  }
  toast.success("Deleted");
  return navigateTo("/dashboard");
}
const labelKeys = Object.keys(DEFAULT_LABELS) as (keyof FormSettings["labels"])[];
const LABEL_NAMES: Record<keyof FormSettings["labels"], string> = { next: "Next button", back: "Back button", submit: "Submit button", start: "Start button", other: "“Other” option", required: "Required (screen readers)", choose: "Dropdown placeholder" };
const seoImage = computed({ get: () => s.value.seo.image || undefined, set: (v) => (s.value.seo.image = v ?? "") });
const needsSignIn = computed(() => s.value.access === "signed_in" || s.value.verifiedOnly || s.value.yswsOnly || s.value.allowlist.length > 0);
</script>

<template>
  <div v-if="form && data" class="settings page">
    <nav class="st-nav" aria-label="Settings sections">
      <a v-for="[id, label] in SECTIONS" :key="id" :href="`#${id}`">{{ label }}</a>
    </nav>
    <div class="st-body stack stack-lg">
      <p v-if="!can('editor')" class="panel muted">You can view these settings; editors can change them.</p>
      <fieldset :disabled="!can('editor')" class="st-fieldset stack-lg">
        <!-- access -->
        <section id="access" class="card card-pad stack">
          <h2>Access</h2>
          <div class="field">
            <label>Who can fill it in</label>
            <UiSeg v-model="s.access" :options="[{ value: 'public', label: 'Anyone with the link' }, { value: 'signed_in', label: 'Hack Club sign-in' }]" />
            <span class="field-hint">{{ s.access === "public" ? "No account needed. One response per browser when “one response” is on." : "People sign in with their Hack Club account. You'll see their name, email and Slack ID, and can prefill from their account." }}</span>
          </div>
          <UiSwitch v-model="s.verifiedOnly" label="Only verified Hack Clubbers" hint="Hack Club has checked their ID." />
          <UiSwitch v-model="s.yswsOnly" label="Only people eligible for YSWS" hint="Teens eligible for You Ship, We Ship programs." />
          <div class="field">
            <label>Invite-only list</label>
            <textarea v-model.lazy="allowlist" class="textarea" rows="3" placeholder="One email or Slack ID per line. Empty = everyone." />
            <span class="field-hint">{{ s.allowlist.length ? `${s.allowlist.length} on the list.` : "Leave empty to let everyone in." }}</span>
          </div>
          <p v-if="needsSignIn && s.access === 'public'" class="field-hint">⚠ These checks need sign-in, so people will be asked to sign in with Hack Club anyway.</p>
          <div class="field">
            <label>Password</label>
            <div class="row">
              <span v-if="form.hasPassword" class="badge tone-green">🔒 Password set</span>
              <input v-model="newPassword" class="input input-sm" type="password" :placeholder="form.hasPassword ? 'New password' : 'Set a password'" style="max-width: 240px" autocomplete="new-password" />
              <button class="btn btn-sm" :disabled="!newPassword || pwBusy" @click="setPassword(newPassword)">{{ form.hasPassword ? "Change" : "Set" }}</button>
              <button v-if="form.hasPassword" class="btn btn-sm btn-danger" :disabled="pwBusy" @click="setPassword(null)">Remove</button>
            </div>
            <span class="field-hint">Everyone needs it before they can see the form.</span>
          </div>
        </section>

        <!-- responses -->
        <section id="responses" class="card card-pad stack">
          <h2>Responses</h2>
          <UiSwitch v-model="s.oneResponse" label="One response per person" :hint="s.access === 'public' ? 'Per browser, since people don\'t sign in.' : 'Per Hack Club account.'" />
          <UiSwitch v-model="s.allowEdits" label="They can edit after sending" :hint="s.reviewable ? 'Until someone starts reviewing it.' : 'While the form is open.'" />
          <UiSwitch v-model="s.allowWithdraw" label="They can withdraw it" />
          <UiSwitch v-model="s.saveDrafts" label="Save drafts as they type" hint="They can pick up later on any device; you see partial responses." />
          <UiSwitch v-model="s.showProgress" label="Show progress" />
          <UiSwitch v-model="s.allowBack" label="Allow going back" />
          <UiSwitch v-model="s.captcha" label="Human check (Cloudflare Turnstile)" :hint="integrations.captcha ? 'Shown before submitting.' : 'Not set up on this instance (TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY), so it won\'t show.'" />
          <div class="bgrid">
            <div class="field">
              <label>Opens</label>
              <input class="input input-sm" type="datetime-local" :value="toLocal(s.opensAt)" @change="s.opensAt = fromLocal(($event.target as HTMLInputElement).value)" />
            </div>
            <div class="field">
              <label>Closes</label>
              <input class="input input-sm" type="datetime-local" :value="toLocal(s.closesAt)" @change="s.closesAt = fromLocal(($event.target as HTMLInputElement).value)" />
            </div>
          </div>
          <span class="field-hint">Times are in your time zone ({{ tz }}). Leave empty for no schedule.</span>
          <BuilderNum :model-value="s.responseLimit ?? undefined" label="Stop after this many responses" :min="1" placeholder="No limit" @update:model-value="s.responseLimit = $event && $event > 0 ? Math.trunc($event) : null" />
          <div class="field">
            <label>Message when it's closed</label>
            <textarea v-model="s.closedMessage" class="textarea" rows="2" />
          </div>
        </section>

        <!-- reviewing -->
        <section id="reviewing" class="card card-pad stack">
          <h2>Reviewing</h2>
          <UiSwitch v-model="s.reviewable" label="Decide on responses" hint="Accept, ask for more info, or reject each one, with notes, scores and blind review. Off for surveys and sign-ups." />
          <template v-if="s.reviewable">
            <UiSwitch v-model="s.blindReview" label="Blind review" hint="Hides names and identifying answers in the review queue." />
            <UiSwitch v-model="s.allowSelfDecide" label="Allow deciding your own response" hint="For testing." />
            <UiSwitch v-model="s.notifyOnDecision" label="Tell them about decisions" :hint="integrations.slack ? 'By Slack DM, or email when there is no Slack ID.' : integrations.email ? 'By email (Slack isn\'t set up).' : 'Neither Slack nor email is set up on this instance, so nothing will be sent.'" />
            <div class="stack">
              <div v-for="k in MESSAGE_KINDS" :key="k" class="msg">
                <div class="brow">
                  <strong class="small">{{ MESSAGE_LABEL[k] }}</strong>
                  <select class="select select-sm" style="width: auto" :value="presetKey(k)" @change="pickPreset(k, ($event.target as HTMLSelectElement).value)">
                    <option v-for="p in MESSAGE_PRESETS[k]" :key="p.key" :value="p.key">{{ p.label }}</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <textarea class="textarea" rows="2" :value="messageFor(k)" @change="setMessage(k, ($event.target as HTMLTextAreaElement).value)" />
                <pre class="msg-preview">{{ previewMessage(k) }}</pre>
              </div>
              <p class="field-hint">Placeholders: <span v-for="p in PLACEHOLDERS" :key="p.token"><code>{{ p.token }}</code> {{ p.help }}; </span></p>
            </div>
            <div class="field">
              <label>When accepted, add them to these Slack channels</label>
              <textarea v-model.lazy="channels" class="textarea mono" rows="2" placeholder="C0123456789" />
              <span v-if="badChannels.length" class="field-error">These don't look like channel IDs: {{ badChannels.join(", ") }}</span>
              <span class="field-hint">Channel IDs, one per line. The Slack bot must be in each channel{{ integrations.slack ? "" : " (Slack isn't set up on this instance)" }}.</span>
            </div>
          </template>
        </section>

        <!-- notifications -->
        <section id="notifications" class="card card-pad stack">
          <h2>Notifications</h2>
          <div class="row row-wrap small">
            <span class="badge" :class="integrations.slack ? 'tone-green' : ''">Slack bot {{ integrations.slack ? "connected" : "not set up" }}</span>
            <span class="badge" :class="integrations.email ? 'tone-green' : ''">Email {{ integrations.email ? "connected" : "not set up" }}</span>
          </div>
          <h3>To your team</h3>
          <div class="field">
            <label>Slack incoming webhook</label>
            <input v-model.lazy="s.slackWebhookUrl" class="input input-sm" placeholder="https://hooks.slack.com/services/…" />
            <span class="field-hint">Posts each new response to the webhook's channel.</span>
          </div>
          <div class="field">
            <label>Or a Slack channel ID</label>
            <input v-model.lazy="s.slackChannelId" class="input input-sm mono" placeholder="C0123456789" :disabled="!integrations.slack" />
            <span class="field-hint">Uses the instance's Slack bot{{ integrations.slack ? "; invite it to the channel first" : ", which isn't set up" }}.</span>
          </div>
          <div class="field">
            <label>Email these people about new responses</label>
            <textarea v-model.lazy="notifyEmails" class="textarea" rows="2" placeholder="one@example.com" :disabled="!integrations.email" />
          </div>
          <h3>To the person who filled it in</h3>
          <UiSwitch v-model="s.notifyOnSubmit" label="Slack DM when we get it" :hint="integrations.slack ? 'Uses the “When we get it” message above. Needs Hack Club sign-in.' : 'Slack isn\'t set up on this instance.'" :disabled="!integrations.slack" />
          <div v-if="!s.reviewable && s.notifyOnSubmit" class="msg">
            <div class="brow">
              <strong class="small">{{ MESSAGE_LABEL.received }}</strong>
              <select class="select select-sm" style="width: auto" :value="presetKey('received')" @change="pickPreset('received', ($event.target as HTMLSelectElement).value)">
                <option v-for="p in MESSAGE_PRESETS.received" :key="p.key" :value="p.key">{{ p.label }}</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <textarea class="textarea" rows="2" :value="messageFor('received')" @change="setMessage('received', ($event.target as HTMLTextAreaElement).value)" />
          </div>
          <UiSwitch v-model="s.emailConfirmation.enabled" label="Email them a confirmation" :hint="integrations.email ? undefined : 'Email isn\'t set up on this instance (SMTP_URL, SMTP_FROM).'" :disabled="!integrations.email" />
          <template v-if="s.emailConfirmation.enabled">
            <div class="field">
              <label>Send to</label>
              <select class="select select-sm" :value="s.emailConfirmation.fieldId ?? ''" @change="s.emailConfirmation.fieldId = ($event.target as HTMLSelectElement).value || undefined">
                <option value="">Their Hack Club email (when signed in)</option>
                <option v-for="f in emailFields" :key="f.id" :value="f.id">Answer to “{{ f.label }}”</option>
              </select>
            </div>
            <div class="field"><label>Subject</label><input v-model="s.emailConfirmation.subject" class="input input-sm" /></div>
            <div class="field"><label>Message</label><textarea v-model="s.emailConfirmation.body" class="textarea" rows="4" /></div>
            <UiSwitch v-model="s.emailConfirmation.includeAnswers" label="Include a copy of their answers" />
          </template>
        </section>

        <!-- webhooks -->
        <section id="webhooks" class="card card-pad stack">
          <div class="brow">
            <h2>Webhooks</h2>
            <button class="btn btn-sm" :disabled="s.webhooks.length >= 10" @click="addWebhook">+ Add webhook</button>
          </div>
          <p class="text-2 small">We POST JSON to your URL when responses change. With a secret, each request has an <code>X-Formwork-Signature: sha256=…</code> HMAC of the body.</p>
          <div v-for="(w, i) in s.webhooks" :key="w.id" class="jump">
            <div class="row">
              <UiSwitch v-model="w.enabled" />
              <input v-model.lazy="w.url" class="input input-sm grow" placeholder="https://example.com/hooks/formwork" aria-label="Webhook URL" />
              <button class="btn btn-ghost btn-sm btn-icon" aria-label="Remove webhook" @click="s.webhooks.splice(i, 1)">✕</button>
            </div>
            <div class="row row-wrap">
              <label v-for="ev in WEBHOOK_EVENTS" :key="ev" class="check small"><input type="checkbox" :checked="w.events.includes(ev)" @change="toggleEvent(i, ev)" /> <code>{{ ev }}</code></label>
            </div>
            <div class="row">
              <input v-model.lazy="w.secret" class="input input-sm mono grow" placeholder="Signing secret (optional)" aria-label="Signing secret" />
              <button class="btn btn-sm" @click="secretFor(i)">Generate</button>
              <button class="btn btn-sm" :disabled="!w.url || testing === w.id" @click="testWebhook(i)">{{ testing === w.id ? "Sending…" : "Send test" }}</button>
            </div>
            <p v-if="testResult[w.id]" class="small" :class="testResult[w.id]!.ok ? 'text-2' : 'field-error'">
              {{ testResult[w.id]!.ok ? `✓ Delivered (HTTP ${testResult[w.id]!.status})` : `✕ ${testResult[w.id]!.error}` }}
            </p>
          </div>
          <p v-if="!s.webhooks.length" class="muted small">No webhooks yet.</p>
          <details v-if="deliveries.length">
            <summary class="small" style="cursor: pointer">Recent deliveries ({{ deliveries.length }})</summary>
            <table class="table" style="margin-top: 8px">
              <thead>
                <tr><th>When</th><th>Event</th><th>URL</th><th>Result</th></tr>
              </thead>
              <tbody>
                <tr v-for="d in deliveries" :key="d.id">
                  <td class="small">{{ timeAgo(d.createdAt) }}</td>
                  <td><code class="small">{{ d.event }}</code></td>
                  <td class="small ellipsis" style="max-width: 220px">{{ d.url }}</td>
                  <td class="small"><span class="badge" :class="d.ok ? 'tone-green' : 'tone-red'">{{ d.ok ? d.status : (d.error ?? "failed") }}</span> <span class="muted">{{ d.durationMs }}ms</span></td>
                </tr>
              </tbody>
            </table>
          </details>
        </section>

        <!-- text -->
        <section id="text" class="card card-pad stack">
          <h2>Text and labels</h2>
          <div class="field">
            <label>Thank-you message</label>
            <textarea v-model="s.confirmation" class="textarea" rows="2" />
            <span class="field-hint">Shown after sending when the form has no endings. Markdown works.</span>
          </div>
          <div class="bgrid">
            <div v-for="k in labelKeys" :key="k" class="field">
              <label>{{ LABEL_NAMES[k] }}</label>
              <input v-model="s.labels[k]" class="input input-sm" :placeholder="DEFAULT_LABELS[k]" />
            </div>
          </div>
        </section>

        <!-- seo -->
        <section id="seo" class="card card-pad stack">
          <h2>Link preview</h2>
          <p class="text-2 small">How the link looks when shared on Slack, Discord or social media.</p>
          <div class="field"><label>Title</label><input v-model="s.seo.title" class="input input-sm" :placeholder="form.title" /></div>
          <div class="field"><label>Description</label><textarea v-model="s.seo.description" class="textarea" rows="2" :placeholder="form.description ?? ''" /></div>
          <BuilderImageInput v-model="seoImage" label="Image (1200×630 works best)" />
          <UiSwitch v-model="s.seo.noindex" label="Hide from search engines" />
        </section>
      </fieldset>

      <!-- team -->
      <section id="team" class="card card-pad stack">
        <h2>Collaborators</h2>
        <div class="members">
          <div v-if="data.owner" class="member">
            <span class="avatar">{{ (data.owner.name ?? data.owner.email ?? "?").slice(0, 1).toUpperCase() }}</span>
            <span class="grow">
              <strong>{{ data.owner.name ?? data.owner.email }}</strong>
              <span class="muted small" style="display: block">{{ data.owner.email }}</span>
            </span>
            <span class="badge tone-purple">Owner</span>
          </div>
          <div v-for="m in data.members" :key="m.email" class="member">
            <span class="avatar">{{ (m.name ?? m.email).slice(0, 1).toUpperCase() }}</span>
            <span class="grow">
              <strong>{{ m.name ?? m.email }}</strong>
              <span class="muted small" style="display: block">{{ m.userId ? m.email : `${m.email} · hasn't signed in yet` }}</span>
            </span>
            <select v-if="can('owner')" class="select select-sm" style="width: auto" :value="m.role" :aria-label="`Role for ${m.email}`" @change="changeRole(m.email, ($event.target as HTMLSelectElement).value as MemberRole)">
              <option v-for="r in MEMBER_ROLES" :key="r" :value="r">{{ r }}</option>
            </select>
            <span v-else class="badge">{{ m.role }}</span>
            <button v-if="can('owner') || m.email === data.me.email?.toLowerCase()" class="btn btn-ghost btn-sm" @click="removeMember(m.email)">{{ m.email === data.me.email?.toLowerCase() ? "Leave" : "Remove" }}</button>
          </div>
        </div>
        <form v-if="can('owner')" class="row row-wrap" @submit.prevent="addMember">
          <input v-model="who" class="input input-sm grow" style="min-width: 200px" placeholder="Email or Slack ID" aria-label="Email or Slack ID" />
          <select v-model="role" class="select select-sm" style="width: auto" aria-label="Role">
            <option v-for="r in MEMBER_ROLES" :key="r" :value="r">{{ r }}</option>
          </select>
          <button class="btn btn-sm btn-primary" :disabled="!who.trim() || adding">Add</button>
        </form>
        <ul class="small text-2" style="margin: 0; padding-left: 18px">
          <li v-for="r in MEMBER_ROLES" :key="r">{{ ROLE_LABEL[r] }}</li>
        </ul>
        <button v-if="can('owner')" class="btn btn-sm" style="align-self: flex-start" @click="transfer">Transfer ownership…</button>
      </section>

      <!-- danger -->
      <section v-if="can('editor')" id="danger" class="card card-pad stack danger-zone">
        <h2>Danger zone</h2>
        <div class="brow">
          <span>
            <strong>{{ form.status === "archived" ? "Restore" : "Archive" }}</strong>
            <span class="muted small" style="display: block">{{ form.status === "archived" ? "Bring it back (closed until you reopen it)." : "Stop taking responses and tuck it away. Responses are kept." }}</span>
          </span>
          <button class="btn btn-sm" @click="archive">{{ form.status === "archived" ? "Restore" : "Archive" }}</button>
        </div>
        <div class="brow">
          <span>
            <strong>Delete</strong>
            <span class="muted small" style="display: block">Forms with responses are archived instead, unless the owner deletes everything.</span>
          </span>
          <button class="btn btn-sm btn-danger" @click="remove">Delete form</button>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
.settings {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 28px;
  max-width: 1040px;
}
.st-nav {
  position: sticky;
  top: calc(var(--topbar) + 110px);
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.st-nav a {
  padding: 6px 10px;
  border-radius: 7px;
  text-decoration: none;
  color: var(--text-2);
  font-weight: 550;
}
.st-nav a:hover {
  background: var(--surface-3);
  color: var(--text);
}
.st-body section {
  scroll-margin-top: calc(var(--topbar) + 110px);
}
.st-body h3 {
  margin-top: 6px;
}
.st-fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.settings .field > .seg {
  align-self: flex-start;
}
.msg {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.msg-preview {
  margin: 0;
  white-space: pre-wrap;
  font-family: var(--font);
  font-size: 12px;
  color: var(--text-2);
  background: var(--surface-2);
  border-radius: 7px;
  padding: 8px 10px;
  border-left: 3px solid var(--purple);
}
.members {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.member {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 4px;
  border-bottom: 1px solid var(--border);
}
.danger-zone {
  border-color: #f3b5bf;
}
@media (max-width: 860px) {
  .settings {
    grid-template-columns: 1fr;
  }
  .st-nav {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
  }
}
</style>
