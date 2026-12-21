<script setup lang="ts">
import { SettingsAccess, SettingsDanger, SettingsEmails, SettingsLanguage, SettingsLinkPreview, SettingsResponses, SettingsReviewing, SettingsTeam } from "#components";

const admin = useFormAdmin();
if (!admin.can("editor")) await navigateTo(`/forms/${admin.id}/results`, { replace: true });
const route = useRoute();
const SECTIONS = [
  { key: "access", label: "Access", icon: "i-lucide-lock", component: SettingsAccess },
  { key: "responses", label: "Responses", icon: "i-lucide-inbox", component: SettingsResponses },
  { key: "reviewing", label: "Reviewing", icon: "i-lucide-list-checks", component: SettingsReviewing },
  { key: "emails", label: "Notifications", icon: "i-lucide-bell", component: SettingsEmails },
  { key: "language", label: "Language", icon: "i-lucide-languages", component: SettingsLanguage },
  { key: "link", label: "Link preview", icon: "i-lucide-link", component: SettingsLinkPreview },
  { key: "team", label: "Collaborators", icon: "i-lucide-users", component: SettingsTeam },
  { key: "danger", label: "Archive or delete", icon: "i-lucide-trash-2", component: SettingsDanger },
];
const current = computed(() => SECTIONS.find((s) => s.key === route.query.section) ?? SECTIONS[0]!);
</script>

<template>
  <div class="scroll-area h-full">
    <div class="mx-auto grid max-w-4xl gap-8 px-6 py-8 md:grid-cols-[12rem_1fr]">
      <nav class="flex gap-0.5 overflow-x-auto md:grid md:content-start" aria-label="Settings">
        <NuxtLink v-for="s in SECTIONS" :key="s.key" :to="{ query: { section: s.key } }" replace class="flex h-8 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm" :class="s.key === current.key ? 'bg-accented/60 font-medium text-highlighted' : 'text-muted hover:text-default'"><UIcon :name="s.icon" class="size-4" />{{ s.label }}</NuxtLink>
      </nav>
      <component :is="current.component" />
    </div>
  </div>
</template>
