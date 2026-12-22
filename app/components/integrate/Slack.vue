<script setup lang="ts">
import { isChannelId } from "#shared/forms/logic";
import { slackAppUrl, type IntegrationView, type SlackConfig } from "#shared/integrations";

const open = defineModel<boolean>("open", { default: false });
const props = defineProps<{ bot: IntegrationView | null }>();
const emit = defineEmits<{ changed: [] }>();
const { id, form, data } = useFormAdmin();
const { ask } = useConfirm();
const s = computed(() => form.value!.settings);
const who = computed(() => props.bot?.config as SlackConfig | undefined);

const token = ref("");
const channel = ref("");
const hook = ref("");
const busy = ref<"connect" | "test" | null>(null);
const error = ref<string | null>(null);
type Mine = { id: string; bot: string; team: string; form: string };
const mine = ref<Mine[]>([]);
watch(open, async (v) => {
  if (!v) return;
  token.value = "";
  error.value = null;
  channel.value = s.value.slackChannelId;
  hook.value = s.value.slackWebhookUrl;
  if (!props.bot) mine.value = await api<Mine[]>("/api/me/slack-bots", { toast: false }).catch(() => []);
});

async function connect(from: { secret: string } | { copyFrom: string }) {
  busy.value = "connect";
  error.value = null;
  try {
    await api(`/api/forms/${id}/integrations`, { method: "POST", toast: false, body: { type: "slack", ...from } });
    data.value!.integrations.slack = true;
    token.value = "";
    emit("changed");
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = null;
  }
}
async function disconnect() {
  if (!(await ask({ title: `Disconnect @${who.value!.bot}?`, body: "This form stops posting, messaging people and inviting them on Slack.", confirm: "Disconnect", danger: true }))) return;
  await api(`/api/forms/${id}/integrations/${props.bot!.id}`, { method: "DELETE" });
  data.value!.integrations.slack = false;
  channel.value = s.value.slackChannelId = "";
  emit("changed");
}
function channelId() {
  const c = channel.value.trim().toUpperCase();
  if (!c || isChannelId(c)) return c;
  notifyError("Use a channel ID like C0123ABCDEF. It's at the bottom of the channel's details in Slack.");
  return null;
}
async function test() {
  const c = channelId();
  if (!c) return;
  busy.value = "test";
  const res = await api<{ ok: boolean; error: string | null }>(`/api/forms/${id}/integrations/${props.bot!.id}/test`, { method: "POST", body: { channel: c } }).catch(() => null);
  // What went wrong shows up on the bot itself.
  if (res?.ok) notifySuccess("Sent. Check the channel.");
  busy.value = null;
  emit("changed");
}
function save() {
  const c = channelId();
  const h = hook.value.trim();
  if (c === null) return;
  if (h && !/^https:\/\/hooks\.slack\.com\/services\//.test(h)) return notifyError("Slack webhook URLs start with https://hooks.slack.com/services/");
  Object.assign(s.value, { slackChannelId: c, slackWebhookUrl: h });
  open.value = false;
  notifySuccess("Saved");
}
</script>

<template>
  <UModal v-model:open="open" title="Slack" description="Post responses, message people and invite them to channels." :ui="{ footer: 'justify-end' }">
    <template #body>
      <div class="grid gap-5">
        <template v-if="bot && who">
          <div class="flex items-center gap-3 rounded-md border border-default px-3 py-2.5">
            <UIcon name="i-simple-icons-slack" class="size-5 shrink-0" style="color: #4a154b" />
            <p class="min-w-0 flex-1 truncate text-sm"><span class="font-medium">@{{ who.bot }}</span> <span class="text-muted">in {{ who.team }}</span></p>
            <UButton size="sm" color="neutral" variant="ghost" label="Disconnect" @click="disconnect" />
          </div>
          <UAlert v-if="bot.lastError" color="error" variant="subtle" :title="bot.lastError" />
          <UFormField label="Post new responses in" description="A channel ID. For a private channel, invite the bot first.">
            <div class="flex gap-2"><UInput v-model="channel" placeholder="C0123ABCDEF" class="flex-1" /><UButton color="neutral" variant="outline" label="Send a test" :loading="busy === 'test'" :disabled="!channel.trim()" @click="test" /></div>
          </UFormField>
          <p class="text-sm text-muted">Messages to respondents<template v-if="who.canInvite"> and channel invites</template> are in <NuxtLink :to="`/forms/${id}/settings?section=reviewing`" class="text-primary hover:underline">Settings, under Reviewing</NuxtLink>. They only reach people in {{ who.team }}.</p>
        </template>
        <template v-else>
          <div v-if="mine.length" class="grid gap-2">
            <p class="text-sm font-medium">Use a bot you already connected</p>
            <button v-for="m in mine" :key="m.id" type="button" class="flex items-center gap-3 rounded-md border border-default px-3 py-2.5 text-left hover:bg-elevated/50 cursor-pointer disabled:opacity-60" :disabled="!!busy" @click="connect({ copyFrom: m.id })">
              <UIcon name="i-simple-icons-slack" class="size-5 shrink-0" style="color: #4a154b" />
              <span class="min-w-0 truncate text-sm"><span class="font-medium">@{{ m.bot }}</span> <span class="text-muted">in {{ m.team }}, from {{ m.form }}</span></span>
            </button>
          </div>
          <div class="grid gap-3">
            <p class="text-sm font-medium">{{ mine.length ? "Or add another" : "Add your bot" }}</p>
            <ol class="list-decimal space-y-1.5 pl-5 text-sm text-muted">
              <li><a :href="slackAppUrl(form!.title)" target="_blank" rel="noopener" class="text-primary hover:underline">Create a Slack app</a>. The name and permissions are filled in, and you can change the name. Have one already? It needs <code>chat:write</code>.</li>
              <li>Click Install to Workspace.</li>
              <li>Copy the Bot User OAuth Token from OAuth &amp; Permissions.</li>
            </ol>
            <UFormField label="Bot token" :error="error ?? undefined" help="Stored encrypted. Nobody can see it again, including people you share the form with.">
              <div class="flex gap-2"><UInput v-model="token" type="password" placeholder="xoxb-…" class="flex-1 font-mono" autocomplete="off" @keydown.enter.prevent="token.trim() && connect({ secret: token })" /><UButton label="Connect" :loading="busy === 'connect'" :disabled="!token.trim()" @click="connect({ secret: token })" /></div>
            </UFormField>
          </div>
        </template>
        <UFormField :label="bot ? 'Or post through an incoming webhook' : 'Only need posts in a channel? Use an incoming webhook'"><UInput v-model="hook" placeholder="https://hooks.slack.com/services/…" /></UFormField>
      </div>
    </template>
    <template #footer>
      <UButton color="neutral" variant="outline" label="Cancel" @click="open = false" />
      <UButton label="Save" @click="save" />
    </template>
  </UModal>
</template>
