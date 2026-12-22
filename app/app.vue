<template>
  <UApp :toaster="{ position: 'bottom-right', duration: 4000 }" :tooltip="{ delayDuration: 300 }">
    <NuxtLoadingIndicator color="var(--ui-primary)" :height="2" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly><AiAppsModal /></ClientOnly>
  </UApp>
</template>
