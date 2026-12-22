<script setup lang="ts">
// How to connect Claude, ChatGPT or another agent, and the ones that are connected.
import { useIntervalFn } from "@vueuse/core";

const { data, refresh, open } = useAiApps();
const { meta } = useMeta();
const { ask } = useConfirm();
const app = ref<"claude" | "chatgpt" | "code">("claude");
// Shows up here by itself once they approve it in the other window.
const { pause, resume } = useIntervalFn(refresh, 4000, { immediate: false });
watch(open, (v) => (v ? (refresh(), resume()) : pause()));
onMounted(() => open.value && (refresh(), resume()));

const name = computed(() => meta.value?.appName ?? "Formwork");
const address = computed(() => data.value?.address ?? "");
const command = computed(() => `claude mcp add --transport http ${name.value.toLowerCase().replace(/[^a-z0-9]+/g, "-")} ${address.value}`);
async function disconnect(a: { id: string; name: string }) {
  if (!(await ask({ title: `Disconnect ${a.name}?`, body: "It loses access to your forms right away. Forms it made stay.", confirm: "Disconnect", danger: true }))) return;
  await api(`/api/me/apps/${a.id}`, { method: "DELETE" });
  refresh();
}
</script>

<template>
  <UModal v-model:open="open" title="Connect your AI" :description="`Claude or ChatGPT can write and design your forms directly in ${name}. No key or copying needed.`" :ui="{ content: 'max-w-lg' }">
    <template #body>
      <div class="grid gap-5">
        <div v-if="data?.apps.length">
          <h3 class="mb-2 text-sm font-medium">Connected</h3>
          <ul class="divide-y divide-default rounded-md border border-default">
            <li v-for="a in data.apps" :key="a.id" class="flex items-center gap-3 px-3 py-2">
              <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ a.name }}</span><span class="text-xs text-muted">{{ a.lastUsedAt ? `Last used ${timeAgo(a.lastUsedAt)}` : "Not used yet" }}</span></span>
              <UButton size="sm" color="neutral" variant="ghost" label="Disconnect" @click="disconnect(a)" />
            </li>
          </ul>
        </div>
        <UFormField :label="`${name}'s address`">
          <div class="flex gap-2"><UInput :model-value="address" readonly class="flex-1 font-mono" @focus="($event.target as HTMLInputElement).select()" /><UButton color="neutral" variant="outline" icon="i-lucide-copy" label="Copy" @click="copyText(address, 'Address copied')" /></div>
        </UFormField>
        <div class="grid gap-3">
          <UTabs v-model="app" :content="false" size="sm" color="neutral" :items="[{ label: 'Claude', value: 'claude' }, { label: 'ChatGPT', value: 'chatgpt' }, { label: 'Claude Code', value: 'code' }]" />
          <ol v-if="app === 'claude'" class="list-decimal space-y-1.5 pl-5 text-sm">
            <li>Open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener" class="text-primary hover:underline">Claude's connectors</a>.</li>
            <li>Choose Add, then Add custom connector.</li>
            <li>Paste the address, continue, and add it. Keep the settings it picks.</li>
            <li>Click Connect and approve it here.</li>
          </ol>
          <ol v-else-if="app === 'chatgpt'" class="list-decimal space-y-1.5 pl-5 text-sm">
            <li>Open ChatGPT in a browser and go to Plugins.</li>
            <li>Click the plus, then Add custom MCP server.</li>
            <li>Name it {{ name }}, paste the address under Connection, and choose OAuth.</li>
            <li>Create it, then sign in and approve it here.</li>
          </ol>
          <div v-else class="grid gap-2 text-sm">
            <p>Run this, then type <code>/mcp</code> in Claude Code to sign in.</p>
            <div class="flex gap-2"><UInput :model-value="command" readonly class="flex-1 font-mono" :ui="{ base: 'text-xs' }" aria-label="Command" /><UButton color="neutral" variant="outline" icon="i-lucide-copy" label="Copy" @click="copyText(command, 'Command copied')" /></div>
          </div>
          <p v-if="app === 'chatgpt'" class="text-sm text-muted">Custom servers depend on your ChatGPT plan, and in a workspace an admin may have to allow them.</p>
        </div>
        <p class="text-sm text-muted">Then just ask, like "design my sign-up form to match hackclub.com". It works on drafts, so you check and publish. It can't delete anything or see what people answered.</p>
      </div>
    </template>
  </UModal>
</template>
