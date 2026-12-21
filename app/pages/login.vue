<script setup lang="ts">
definePageMeta({ layout: "blank" });
useHead({ title: "Sign in" });
const route = useRoute();
const next = computed(() => {
  const n = typeof route.query.next === "string" ? route.query.next : "/dashboard";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
});
const error = computed(() => (typeof route.query.error === "string" ? route.query.error : null));
const { load } = useMe();
const { meta, load: loadMeta } = useMeta();
const [me] = await Promise.all([load(true).catch(() => null), loadMeta().catch(() => null)]);
if (me?.user) await navigateTo(next.value, { replace: true });
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <div class="w-full max-w-xs text-center">
      <AppLogo />
      <h1 class="mt-8 text-xl font-semibold text-highlighted">Sign in</h1>
      <p class="mt-1.5 text-sm text-muted">Use your Hack Club account.</p>
      <UAlert v-if="error" color="error" variant="subtle" :title="error" class="mt-5 text-left" />
      <UButton class="mt-6" size="lg" block label="Continue with Hack Club" :to="loginUrl(next)" external />
      <p v-if="meta?.devLogin" class="mt-4 text-xs text-muted">Dev login is on, so this skips Hack Club.</p>
      <p v-else-if="meta && !meta.hcaConfigured" class="mt-4 text-xs text-muted">Sign-in isn't set up on this server. Set <code>HCA_CLIENT_ID</code> and <code>HCA_CLIENT_SECRET</code>.</p>
    </div>
  </main>
</template>
