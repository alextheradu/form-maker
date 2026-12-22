<script setup lang="ts">
// Someone's AI app wants to connect. Shows who's asking and what they'd be able to do.
definePageMeta({ middleware: "auth", layout: "blank" });
useHead({ title: "Connect an app" });
const route = useRoute();
const { me, load } = useMe();
const { meta, load: loadMeta } = useMeta();
await Promise.all([load(), loadMeta()]);
const { data: app, error } = await useFetch<{ name: string; host: string; local: boolean }>("/api/oauth/request", { query: route.query });
const problem = computed(() => (error.value ? errorMessage(error.value) : null));
const busy = ref<"yes" | "no" | null>(null);
async function decide(allow: boolean) {
  busy.value = allow ? "yes" : "no";
  try {
    const { url } = await api<{ url: string }>("/api/oauth/decide", { method: "POST", body: { allow, query: route.query } });
    window.location.href = url;
  } catch {
    busy.value = null;
  }
}
const CAN = ["See your forms and their questions", "Write new forms and change ones you can edit", "Design how they look"];
</script>

<template>
  <main class="grid min-h-dvh place-items-center bg-muted p-6">
    <div class="w-full max-w-sm">
      <div class="mb-6 flex justify-center"><AppLogo /></div>
      <div class="rounded-lg border border-default bg-default p-6">
        <template v-if="app">
          <h1 class="text-lg font-semibold text-highlighted">Connect {{ app.name }}?</h1>
          <p class="mt-1 text-sm text-muted">{{ app.local ? "It runs on this computer." : "" }} You're signed in as {{ me?.user?.name ?? me?.user?.email }}.</p>
          <dl class="mt-4 rounded-md bg-muted px-3 py-2.5 text-sm"><dt class="text-xs text-muted">Sends you back to</dt><dd class="font-medium break-all">{{ app.host }}</dd></dl>
          <p class="mt-5 text-sm font-medium">It will be able to</p>
          <ul class="mt-2 grid gap-1.5 text-sm"><li v-for="c in CAN" :key="c" class="flex gap-2"><UIcon name="i-lucide-check" class="mt-0.5 size-4 shrink-0 text-success" />{{ c }}</li></ul>
          <p class="mt-4 text-sm text-muted">It can't publish, delete anything, or see what people answered. You can disconnect it at any time.</p>
          <UAlert v-if="app.local" class="mt-4" color="warning" variant="subtle" title="Only continue if you just started this" description="Any program on this computer can ask to connect under this name." />
          <div class="mt-6 grid grid-cols-2 gap-2">
            <UButton color="neutral" variant="outline" block label="Cancel" :loading="busy === 'no'" :disabled="!!busy" @click="decide(false)" />
            <UButton block label="Connect" :loading="busy === 'yes'" :disabled="!!busy" @click="decide(true)" />
          </div>
        </template>
        <template v-else>
          <h1 class="text-lg font-semibold text-highlighted">Can't connect this app</h1>
          <p class="mt-1.5 text-sm text-muted">{{ problem ?? "Go back to the app and try again." }}</p>
          <UButton class="mt-5" color="neutral" variant="outline" :label="`Go to ${meta?.appName ?? 'your forms'}`" to="/dashboard" />
        </template>
      </div>
    </div>
  </main>
</template>
