<script setup lang="ts">
definePageMeta({ layout: "blank" });
const { load } = useMe();
const { meta, load: loadMeta } = useMeta();
const [me] = await Promise.all([load(true).catch(() => null), loadMeta().catch(() => null)]);
if (me?.user) await navigateTo("/dashboard", { replace: true });
const name = computed(() => meta.value?.appName ?? "Formwork");
useSeoMeta({ title: () => `${name.value}: forms for Hack Club`, description: "A free form builder for Hack Club, with logic, reviewing, Hack Club sign-in and your own design." });

const FEATURES = [
  { icon: "i-lucide-mouse-pointer-click", title: "Edit on the page", text: "Drag fields in, put them side by side and type right on the form." },
  { icon: "i-lucide-workflow", title: "Logic", text: "Branch between pages and endings on a map. Show, hide and calculate from any answer." },
  { icon: "i-lucide-palette", title: "Your design", text: "Backgrounds, layouts, fonts and CSS. Or point AI at a repo or a screenshot to match." },
  { icon: "i-lucide-badge-check", title: "Hack Club sign-in", text: "Ask for a verified or YSWS-eligible account, and fill in names and addresses for people." },
  { icon: "i-lucide-star", title: "Reviewing", text: "Accept, reject or ask for more. Score answers against a rubric, with names hidden if you like." },
  { icon: "i-lucide-plug", title: "Integrations", text: "Send responses to Airtable, Slack, Discord, email or any webhook." },
];
</script>

<template>
  <div>
    <header class="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
      <AppLogo />
      <UButton color="neutral" variant="outline" label="Sign in" to="/login" />
    </header>
    <main>
      <section class="mx-auto max-w-3xl px-6 pb-14 pt-16 text-center sm:pt-24">
        <h1 class="text-balance text-4xl font-semibold tracking-tight text-highlighted sm:text-5xl">Forms for Hack Club, without the paywall</h1>
        <p class="mx-auto mt-5 max-w-xl text-pretty text-lg text-muted">Build sign-ups, applications and surveys that look like your project. Every feature is free.</p>
        <UButton class="mt-8" size="xl" label="Get started" :to="loginUrl('/dashboard')" external />
      </section>
      <div class="mx-auto max-w-6xl px-6">
        <img src="/editor.webp" width="2880" height="1800" :alt="`The ${name} editor: fields on the left, the form in the middle and settings on the right`" class="w-full rounded-lg border border-default shadow-lg" />
      </div>
      <section class="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-6 py-24 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="f in FEATURES" :key="f.title">
          <UIcon :name="f.icon" class="size-5 text-primary" />
          <h2 class="mt-3 font-medium text-highlighted">{{ f.title }}</h2>
          <p class="mt-1 text-sm text-muted">{{ f.text }}</p>
        </div>
      </section>
    </main>
    <footer class="border-t border-default py-8 text-center text-sm text-muted">{{ name }}, a form builder for Hack Club</footer>
  </div>
</template>
