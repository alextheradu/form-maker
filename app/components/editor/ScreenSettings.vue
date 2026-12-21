<script setup lang="ts">
// Settings of whatever is on the canvas when no field is selected: cover, page or ending.
import type { Ending, FormPage } from "#shared/forms/types";

const editor = useEditor();
const { def, page, ending, screen, form } = editor;
defineEmits<{ logic: [] }>();

const setPage = (patch: Partial<FormPage>) => Object.assign(page.value!, patch);
const setEnding = (patch: Partial<Ending>) => Object.assign(ending.value!, patch);
const pageSources = computed(() => ruleSources(def.value, { pageId: page.value?.id }));
const endingSources = computed(() => ruleSources(def.value, { everything: true }));
const jumps = computed(() => page.value?.jumps ?? []);
const targetName = (to: string) => (to === "submit" ? "submit" : to.startsWith("end:") ? (def.value.endings?.find((e) => e.id === to.slice(4))?.title ?? "a missing ending") : pageName(def.value, to));

const redirects = ref(false);
watch(ending, (e) => (redirects.value = e?.redirectUrl !== undefined), { immediate: true });
function setRedirect(on?: boolean) {
  redirects.value = !!on;
  if (!on) setEnding({ redirectUrl: undefined, redirectDelay: undefined });
}
</script>

<template>
  <div v-if="screen.kind === 'cover' && def.welcome">
    <header class="border-b border-default px-4 py-3.5 text-sm font-medium text-highlighted">Cover</header>
    <PanelSection title="Content">
      <UFormField label="Title"><UInput :model-value="def.welcome.title ?? form.title" @update:model-value="def.welcome.title = String($event)" /></UFormField>
      <EditorRichInput v-model="def.welcome.body" label="Text" :rows="3" />
      <UFormField label="Button"><UInput :model-value="def.welcome.buttonLabel ?? ''" placeholder="Start" @update:model-value="def.welcome.buttonLabel = String($event)" /></UFormField>
      <PanelMedia v-model="def.welcome.image" label="Image" />
    </PanelSection>
    <div class="p-4"><UButton color="error" variant="ghost" size="sm" icon="i-lucide-trash-2" label="Remove cover" @click="editor.toggleCover(false)" /></div>
  </div>

  <div v-else-if="screen.kind === 'ending' && ending">
    <header class="border-b border-default px-4 py-3.5 text-sm font-medium text-highlighted">Ending</header>
    <PanelSection title="Content">
      <UFormField label="Title"><UInput :model-value="ending.title" @update:model-value="setEnding({ title: String($event) })" /></UFormField>
      <EditorRichInput label="Text" :rows="3" :model-value="ending.body" @update:model-value="setEnding({ body: $event })" />
      <PanelMedia label="Image" :model-value="ending.image" @update:model-value="setEnding({ image: $event })" />
      <PanelToggle label="Offer a PDF of the answers" :model-value="ending.showPdf" @update:model-value="setEnding({ showPdf: $event || undefined })" />
      <PanelToggle label="Show quiz score" :model-value="ending.showScore" @update:model-value="setEnding({ showScore: $event || undefined })" />
    </PanelSection>
    <PanelSection title="Button" :collapsed="!ending.buttonUrl">
      <UFormField label="Link"><UInput :model-value="ending.buttonUrl ?? ''" placeholder="https://" @change="setEnding({ buttonUrl: ($event.target as HTMLInputElement).value.trim() || undefined })" /></UFormField>
      <UFormField label="Label"><UInput :model-value="ending.buttonLabel ?? ''" placeholder="Continue" @update:model-value="setEnding({ buttonLabel: String($event) || undefined })" /></UFormField>
    </PanelSection>
    <PanelSection title="Redirect" :collapsed="!redirects">
      <PanelToggle label="Redirect to another page" :model-value="redirects" @update:model-value="setRedirect" />
      <template v-if="redirects">
        <EditorRichInput label="URL" :rows="1" placeholder="https://example.com/?email={{email}}" :model-value="ending.redirectUrl" @update:model-value="setEnding({ redirectUrl: $event })" />
        <UFormField label="Wait first"><PanelNum :model-value="ending.redirectDelay ?? 0" :min="0" :max="60" suffix="seconds" @update:model-value="setEnding({ redirectDelay: $event ?? 0 })" /></UFormField>
      </template>
    </PanelSection>
    <PanelSection v-if="(def.endings?.length ?? 0) > 1" title="Who sees this" :collapsed="!ending.showIf">
      <p class="text-xs text-muted">{{ ending.showIf ? "People land here when this is true." : "Used when no other ending matches." }}</p>
      <EditorRuleEditor :model-value="ending.showIf" :sources="endingSources" @update:model-value="setEnding({ showIf: $event })" />
    </PanelSection>
  </div>

  <div v-else-if="page">
    <header class="border-b border-default px-4 py-3.5 text-sm font-medium text-highlighted">{{ pageName(def, page.id) }}</header>
    <PanelSection title="Page">
      <UFormField label="Title"><UInput :model-value="page.title ?? ''" @update:model-value="setPage({ title: String($event) || undefined })" /></UFormField>
      <EditorRichInput label="Description" :rows="2" :model-value="page.description" @update:model-value="setPage({ description: $event })" />
      <UFormField v-if="page.id !== def.pages.at(-1)!.id" label="Button"><UInput :model-value="page.nextLabel ?? ''" :placeholder="form.settings.labels.next" @update:model-value="setPage({ nextLabel: String($event) || undefined })" /></UFormField>
      <PanelMedia label="Image" :model-value="page.image" @update:model-value="setPage({ image: $event })" />
    </PanelSection>
    <PanelSection v-if="page.id !== def.pages[0]!.id" title="Show this page" :collapsed="!page.showIf">
      <p class="text-xs text-muted">{{ page.showIf ? "Skipped unless this is true." : "Always shown." }}</p>
      <EditorRuleEditor :model-value="page.showIf" :sources="pageSources" @update:model-value="setPage({ showIf: $event })" />
    </PanelSection>
    <PanelSection title="After this page">
      <ul v-if="jumps.length" class="grid gap-1.5 text-xs">
        <li v-for="(j, i) in jumps" :key="i" class="rounded-md border border-default px-2.5 py-2">
          <template v-if="j.conditions.length"><span class="text-muted">When {{ describeRule(def, j) }},</span> go to {{ targetName(j.to) }}</template>
          <template v-else>Go to {{ targetName(j.to) }}</template>
        </li>
      </ul>
      <p v-else class="text-xs text-muted">{{ page.id === def.pages.at(-1)!.id ? "Submits the form and shows the ending." : "Continues to the next page." }}</p>
      <UButton size="sm" color="neutral" variant="outline" icon="i-lucide-workflow" label="Edit logic" class="justify-self-start" @click="$emit('logic')" />
    </PanelSection>
  </div>
</template>
