<script setup lang="ts">
// Applies a theme: variables, classes, background layers, fonts, chrome around the card, logo,
// cover and scoped custom CSS. Everything form-shaped goes in the default slot.
import type { Theme } from "#shared/theme/schema";
import { backgroundLayers, fontFaceCss, googleFontHrefs, rebaseAsset, scopeCss, themeClasses, themeVars } from "#shared/theme/css";
import { THEME } from "./context";
import StyleTag from "./StyleTag";

const props = withDefaults(
  defineProps<{
    theme: Theme;
    title?: string;
    /** Inside a panel (builder preview, embeds) rather than the whole page. */
    contained?: boolean;
    /** Image for the split layout's side panel (page image, welcome image…). */
    panelImage?: string | null;
    panelCaption?: string | null;
    extraClass?: string | string[];
  }>(),
  { title: "", contained: false, panelImage: null, panelCaption: null, extraClass: "" },
);

const scope = `fw${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
const sources = useAssetSources();
// Presets point at the Hack Club assets CDN; follow NUXT_PUBLIC_HACKCLUB_ASSETS_URL if it's moved.
const t = computed<Theme>(() => {
  const th = props.theme;
  return {
    ...th,
    background: { ...th.background, image: { ...th.background.image, url: rebaseAsset(th.background.image.url, sources) } },
    branding: { ...th.branding, logo: rebaseAsset(th.branding.logo, sources), cover: rebaseAsset(th.branding.cover, sources) },
  };
});
provide(THEME, t);
const vars = computed(() => themeVars(t.value));
const classes = computed(() => themeClasses(t.value));
const bg = computed(() => backgroundLayers(t.value));
const css = computed(() => {
  const faces = fontFaceCss(t.value, sources);
  const custom = t.value.customCss ? scopeCss(t.value.customCss, `[data-fw="${scope}"]`) : "";
  return [faces, custom].filter(Boolean).join("\n");
});
useHead(() => ({ link: googleFontHrefs(t.value, sources).map((href) => ({ rel: "stylesheet", href, key: href })) }));

const split = computed(() => t.value.layout.mode === "split");
const panelStyle = computed(() => {
  const img = props.panelImage || (t.value.background.type === "image" ? t.value.background.image.url : "");
  if (img) return { backgroundImage: `linear-gradient(180deg, transparent 50%, rgba(0,0,0,.45)), url("${img}")` };
  if (t.value.background.type === "gradient") return { backgroundImage: `linear-gradient(${t.value.background.gradient.angle}deg, ${t.value.background.gradient.stops.map((s) => `${s.color} ${s.at}%`).join(", ")})` };
  return { background: `linear-gradient(160deg, ${t.value.colors.primary}, color-mix(in srgb, ${t.value.colors.primary} 60%, #000))` };
});
const chromeTitle = computed(() => t.value.chrome.title || props.title);
const logoOutside = computed(() => t.value.branding.logo && t.value.branding.logoPosition !== "card");
</script>

<template>
  <div class="fw-root" :data-fw="scope" :class="[...classes, contained ? 'fw-contained' : 'fw-page-mode', extraClass]" :style="vars">
    <StyleTag :css="css" />
    <div class="fw-bg" :class="bg.animatedClass" :style="bg.base" aria-hidden="true">
      <div v-if="t.background.type === 'animated' && t.background.animated.kind === 'aurora'" class="fw-anim-extra" />
      <div v-if="bg.image" class="fw-bg-image" :style="bg.image" />
      <div v-if="bg.overlay" class="fw-bg-overlay" :style="bg.overlay" />
    </div>
    <slot name="top" />
    <div class="fw-stage">
      <aside v-if="split" class="fw-split-panel" :style="panelStyle">
        <div v-if="panelCaption" class="fw-split-panel-caption">{{ panelCaption }}</div>
      </aside>
      <div :class="split ? 'fw-split-main' : 'fw-main'">
        <div class="fw-shell">
          <div v-if="logoOutside" class="fw-logo-bar" :class="{ center: t.branding.logoPosition === 'top-center' }">
            <img class="fw-logo" :src="t.branding.logo" alt="" />
          </div>
          <div class="fw-card">
            <div class="fw-chrome-bar" aria-hidden="true">
              <template v-if="t.chrome.kind === 'window-retro'">
                <span class="fw-chrome-title">{{ chromeTitle }}</span>
                <span class="fw-chrome-buttons"><i /><i /><i /></span>
              </template>
              <template v-else>
                <span class="fw-chrome-buttons"><i /><i /><i /></span>
                <span class="fw-chrome-title">{{ t.chrome.kind === "terminal" ? `~/${chromeTitle.toLowerCase().replace(/\s+/g, "-")}` : chromeTitle }}</span>
                <span class="fw-chrome-spacer" />
              </template>
            </div>
            <div v-if="t.branding.cover" class="fw-cover" :style="{ backgroundImage: `url('${t.branding.cover}')` }" />
            <div class="fw-card-inner">
              <div v-if="t.branding.logo && t.branding.logoPosition === 'card'" class="fw-logo-bar">
                <img class="fw-logo" :src="t.branding.logo" alt="" />
              </div>
              <slot />
            </div>
          </div>
          <slot name="after" />
        </div>
      </div>
    </div>
  </div>
</template>
