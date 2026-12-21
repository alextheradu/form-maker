<script setup lang="ts">
const { me, load } = useMe();
const { meta, load: loadMeta } = useMeta();
await Promise.all([load().catch(() => null), loadMeta().catch(() => null)]);
const route = useRoute();
const appName = computed(() => meta.value?.appName ?? "Formwork");
useHead({ titleTemplate: (t) => (t ? `${t} · ${appName.value}` : appName.value) });
</script>

<template>
  <div class="app">
    <header class="topbar">
      <NuxtLink to="/dashboard" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="3" width="18" height="18" rx="5" fill="var(--accent)" /><path d="M8 8.5h8M8 12h8M8 15.5h5" stroke="#fff" stroke-width="2" stroke-linecap="round" /></svg>
        </span>
        <span>{{ appName }}</span>
      </NuxtLink>
      <nav v-if="me?.user" class="topnav">
        <NuxtLink to="/dashboard" :class="{ active: route.path === '/dashboard' }">Forms</NuxtLink>
        <NuxtLink to="/themes">Themes</NuxtLink>
        <NuxtLink to="/me">My responses</NuxtLink>
      </nav>
      <div class="grow" />
      <template v-if="me?.user">
        <UiMenu align="right" label="Account">
          <template #trigger="{ toggle }">
            <button class="avatar-btn" @click.stop="toggle">
              <span class="avatar">{{ (me.user.name ?? me.user.email ?? "?").slice(0, 1).toUpperCase() }}</span>
              <span class="avatar-name">{{ me.user.name ?? me.user.email }}</span>
            </button>
          </template>
          <div class="menu-head">
            <strong>{{ me.user.name }}</strong>
            <span class="muted small">{{ me.user.email }}</span>
            <span v-if="me.isAdmin" class="badge tone-purple" style="margin-top: 4px; align-self: flex-start">Instance admin</span>
          </div>
          <hr />
          <NuxtLink to="/me">My responses</NuxtLink>
          <button @click="logout">Sign out</button>
        </UiMenu>
      </template>
      <NuxtLink v-else :to="`/login?next=${encodeURIComponent(route.fullPath)}`" class="btn btn-sm">Sign in</NuxtLink>
    </header>
    <main><slot /></main>
  </div>
</template>

<style>
.topbar {
  position: sticky;
  top: 0;
  z-index: 50;
  height: var(--topbar);
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 20px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: saturate(1.4) blur(10px);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 750;
  font-size: 15px;
  text-decoration: none;
  letter-spacing: -0.01em;
}
.brand-mark {
  display: inline-flex;
}
.topnav {
  display: flex;
  gap: 2px;
}
.topnav a {
  padding: 6px 10px;
  border-radius: 7px;
  text-decoration: none;
  font-weight: 550;
  color: var(--text-2);
}
.topnav a:hover {
  background: var(--surface-2);
  color: var(--text);
}
.topnav a.router-link-active,
.topnav a.active {
  color: var(--text);
  background: var(--surface-3);
}
.avatar-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: none;
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 8px;
}
.avatar-btn:hover {
  background: var(--surface-2);
}
.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--red), var(--orange));
  color: #fff;
  font-weight: 700;
  font-size: 13px;
}
.avatar-name {
  font-weight: 550;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.menu-head {
  display: flex;
  flex-direction: column;
  padding: 8px 10px;
}
@media (max-width: 720px) {
  .avatar-name {
    display: none;
  }
  .topnav a:not(.router-link-active) {
    display: none;
  }
}
</style>
