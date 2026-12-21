<script setup lang="ts">
definePageMeta({ layout: "blank" });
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
const appName = computed(() => meta.value?.appName ?? "Formwork");
useHead({ title: () => `Sign in · ${appName.value}` });
</script>

<template>
  <div class="login-page">
    <div class="login-card card">
      <NuxtLink to="/" class="brand login-brand">
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="var(--accent)" /><path d="M8 8.5h8M8 12h8M8 15.5h5" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
        <span>{{ appName }}</span>
      </NuxtLink>
      <div class="stack stack-sm" style="text-align: center">
        <h1>Sign in</h1>
        <p class="text-2">Use your Hack Club account to build forms, review responses and pick up where you left off.</p>
      </div>
      <p v-if="error" class="login-error" role="alert">{{ error }}</p>
      <a :href="loginUrl(next)" class="btn btn-primary btn-lg btn-block hc-btn">
        <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16 2C4.5 2 2 4.5 2 16s2.5 14 14 14 14-2.5 14-14S27.5 2 16 2Zm6.6 21.5h-3.4v-6.6c0-1.7-.6-2.6-1.9-2.6-1.4 0-2.3 1-2.3 2.7v6.5H9.6V7.6l3.4-.6v6.2c.8-1.2 2.1-1.9 3.6-1.9 3.4 0 6 1.9 6 5.9v6.3Z" /></svg>
        Continue with Hack Club
      </a>
      <p v-if="meta?.devLogin" class="login-dev small">
        <strong>Dev login is on</strong> (DEV_LOGIN=1), so this skips Hack Club and lets you pick any name. Never enable it in production.
      </p>
      <p v-else-if="meta && !meta.hcaConfigured" class="login-dev small">
        Hack Club sign-in isn't configured on this instance yet. Set <code>HCA_CLIENT_ID</code> and <code>HCA_CLIENT_SECRET</code>.
      </p>
      <p class="muted tiny" style="text-align: center">No Hack Club account? You'll be able to make one on the next screen. It's free.</p>
    </div>
  </div>
</template>

<style>
.login-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background:
    radial-gradient(1200px 600px at 10% -10%, #ffe1e6 0, transparent 60%),
    radial-gradient(900px 500px at 110% 110%, #ffe9d6 0, transparent 60%),
    var(--bg);
}
.login-card {
  width: min(400px, 100%);
  padding: 32px 28px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-shadow: var(--shadow);
}
.login-brand {
  justify-content: center;
  font-size: 18px;
}
.hc-btn {
  gap: 10px;
}
.login-error {
  padding: 10px 12px;
  border-radius: 8px;
  background: #fdecef;
  color: #b4213a;
  font-size: 13px;
}
.login-dev {
  padding: 10px 12px;
  border-radius: 8px;
  background: #fdf3d3;
  color: #6d4e00;
}
</style>
