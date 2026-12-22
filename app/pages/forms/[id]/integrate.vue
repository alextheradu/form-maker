<script setup lang="ts">
import type { AirtableConfig, CalendarConfig, DiscordConfig, IntegrationType, IntegrationView, SlackConfig, StripeConfig } from "#shared/integrations";

const admin = useFormAdmin();
if (!admin.can("editor")) await navigateTo(`/forms/${admin.id}/results`, { replace: true });
const { form } = admin;
const s = computed(() => form.value!.settings);
const { all, refresh } = useConnections(admin.id);
onMounted(refresh);
const connected = computed(() => (all.value ?? []).filter((i) => i.type !== "slack"));
const slackBot = computed(() => all.value?.find((i) => i.type === "slack") ?? null);
const { ask } = useConfirm();

const editing = ref<{ type: IntegrationType; row: IntegrationView | null } | null>(null);
const slackOpen = ref(false);
const webhookOpen = ref(false);
const APPS = [
  { key: "airtable", name: "Airtable", icon: "i-simple-icons-airtable", color: "#18BFFF", text: "Add each response to a table, and keep it updated.", open: () => (editing.value = { type: "airtable", row: null }) },
  { key: "slack", name: "Slack", icon: "i-simple-icons-slack", color: "#4A154B", text: "Post responses, message people and invite them, with your own bot.", open: () => (slackOpen.value = true) },
  { key: "discord", name: "Discord", icon: "i-simple-icons-discord", color: "#5865F2", text: "Post new responses in a channel.", open: () => (editing.value = { type: "discord", row: null }) },
  { key: "stripe", name: "Stripe", icon: "i-simple-icons-stripe", color: "#635BFF", text: "Take card payments with a payment field.", open: () => (editing.value = { type: "stripe", row: null }) },
  { key: "calendar", name: "Calendar", icon: "i-lucide-calendar", color: "var(--ui-text)", text: "Hide scheduling times when you're busy.", open: () => (editing.value = { type: "calendar", row: null }) },
  { key: "webhook", name: "Webhooks", icon: "i-lucide-webhook", color: "var(--ui-text)", text: "Send responses to any URL, including Zapier, Make and n8n.", open: () => (webhookOpen.value = true) },
];
const appOf = (type: string) => APPS.find((a) => a.key === type)!;
function describe(i: IntegrationView) {
  if (i.type === "airtable") return [(i.config as AirtableConfig).baseName, (i.config as AirtableConfig).tableName].filter(Boolean).join(", ") || "For record pickers";
  if (i.type === "stripe") return (i.config as StripeConfig).publishableKey.includes("_test_") ? "Test mode" : "Live";
  if (i.type === "calendar") return (i.config as CalendarConfig).name;
  return (i.config as DiscordConfig).includeAnswers ? "With answers" : "Without answers";
}
/** Takes responses, rather than just serving a field. */
const receives = (i: IntegrationView) => i.type === "discord" || (i.type === "airtable" && !!(i.config as AirtableConfig).tableId);

async function toggle(i: IntegrationView, enabled: boolean) {
  await api(`/api/forms/${admin.id}/integrations/${i.id}`, { method: "PATCH", body: { enabled } });
  i.enabled = enabled;
}
async function test(i: IntegrationView) {
  const res = await api<{ ok: boolean; error: string | null }>(`/api/forms/${admin.id}/integrations/${i.id}/test`, { method: "POST" }).catch(() => null);
  if (res) res.ok ? notifySuccess("Sent your newest response") : notifyError(res.error ?? "It didn't work");
  refresh();
}
async function remove(i: IntegrationView) {
  if (!(await ask({ title: `Disconnect ${appOf(i.type).name}?`, body: receives(i) ? "New responses stop going there. What was already sent stays." : "Fields that use it stop working until you connect another.", confirm: "Disconnect", danger: true }))) return;
  await api(`/api/forms/${admin.id}/integrations/${i.id}`, { method: "DELETE" });
  refresh();
}
const menu = (i: IntegrationView) => [
  [
    { label: "Edit", icon: "i-lucide-pencil", onSelect: () => (editing.value = { type: i.type, row: i }) },
    ...(receives(i) ? [{ label: "Send newest response", icon: "i-lucide-send", onSelect: () => test(i) }] : []),
  ],
  [{ label: "Disconnect", icon: "i-lucide-unplug", color: "error" as const, onSelect: () => remove(i) }],
];
const slackOn = computed(() => !!(slackBot.value || s.value.slackWebhookUrl || s.value.slackChannelId));
const hooks = computed(() => s.value.webhooks.filter((w) => w.url));
const anything = computed(() => connected.value.length || slackOn.value || hooks.value.length);
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto max-w-4xl px-6 py-8">
      <section v-if="anything" class="mb-10">
        <h1 class="mb-3 text-sm font-medium text-highlighted">Connected</h1>
        <ul class="divide-y divide-default rounded-lg border border-default bg-default">
          <li v-for="i in connected" :key="i.id" class="flex items-center gap-3 px-4 py-3">
            <UIcon :name="appOf(i.type).icon" class="size-5" :style="{ color: appOf(i.type).color }" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">{{ appOf(i.type).name }} <span class="font-normal text-muted">{{ describe(i) }}</span></p>
              <p v-if="i.lastError" class="truncate text-xs text-error" :title="i.lastError">{{ i.lastError }}</p>
              <p v-else-if="receives(i)" class="text-xs text-muted">{{ i.lastRunAt ? `Last sent ${timeAgo(i.lastRunAt)}` : "Nothing sent yet" }}</p>
            </div>
            <USwitch v-if="receives(i)" :model-value="i.enabled" size="sm" :aria-label="`${appOf(i.type).name} on`" @update:model-value="toggle(i, $event)" />
            <UDropdownMenu :items="menu(i)" :content="{ align: 'end' }"><UButton color="neutral" variant="ghost" icon="i-lucide-ellipsis" aria-label="Options" /></UDropdownMenu>
          </li>
          <li v-if="slackOn" class="flex items-center gap-3 px-4 py-3">
            <UIcon :name="appOf('slack').icon" class="size-5" :style="{ color: appOf('slack').color }" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">Slack <span class="font-normal text-muted">{{ [slackBot && `@${(slackBot.config as SlackConfig).bot} in ${(slackBot.config as SlackConfig).team}`, slackBot && s.slackChannelId, s.slackWebhookUrl && "Incoming webhook"].filter(Boolean).join(", ") || "Needs a bot to post" }}</span></p>
              <p v-if="slackBot?.lastError" class="truncate text-xs text-error" :title="slackBot.lastError">{{ slackBot.lastError }}</p>
            </div>
            <UButton size="sm" color="neutral" variant="outline" label="Edit" @click="slackOpen = true" />
          </li>
          <li v-if="hooks.length" class="flex items-center gap-3 px-4 py-3">
            <UIcon name="i-lucide-webhook" class="size-5" />
            <p class="flex-1 text-sm font-medium">Webhooks <span class="font-normal text-muted">{{ plural(hooks.length, "endpoint") }}</span></p>
            <UButton size="sm" color="neutral" variant="outline" label="Edit" @click="webhookOpen = true" />
          </li>
        </ul>
      </section>
      <h2 class="mb-3 text-sm font-medium text-highlighted">{{ anything ? "Add another" : "Connect this form" }}</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <button v-for="a in APPS" :key="a.key" type="button" class="flex items-start gap-4 rounded-lg border border-default bg-default p-4 text-left hover:border-accented cursor-pointer" @click="a.open()">
          <UIcon :name="a.icon" class="mt-0.5 size-6 shrink-0" :style="{ color: a.color }" />
          <span><span class="block text-sm font-medium text-highlighted">{{ a.name }}</span><span class="mt-0.5 block text-sm text-muted">{{ a.text }}</span></span>
        </button>
      </div>
      <p class="mt-6 text-sm text-muted">Looking for email? It's in <NuxtLink :to="`/forms/${admin.id}/settings?section=emails`" class="text-primary hover:underline">Settings, under Notifications</NuxtLink>.</p>
    </div>
    <IntegrateAirtable v-if="editing?.type === 'airtable'" :row="editing.row" @close="editing = null" @saved="refresh()" />
    <IntegrateDiscord v-if="editing?.type === 'discord'" :row="editing.row" @close="editing = null" @saved="refresh()" />
    <IntegrateStripe v-if="editing?.type === 'stripe'" :row="editing.row" @close="editing = null" @saved="refresh()" />
    <IntegrateCalendar v-if="editing?.type === 'calendar'" :row="editing.row" @close="editing = null" @saved="refresh()" />
    <IntegrateSlack v-model:open="slackOpen" :bot="slackBot" @changed="refresh()" />
    <IntegrateWebhooks v-model:open="webhookOpen" />
  </div>
</template>
