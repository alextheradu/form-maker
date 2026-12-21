<script setup lang="ts">
// A small, static preview of a theme: its background, a card with a title, an input, a choice and
// a button, all in the theme's own colors, fonts and shapes. Used by the themes page and the AI designer.
import type { Theme } from "#shared/theme/schema";
import { backgroundLayers, fontFaceCss, googleFontHrefs, rebaseAsset, themeVars } from "#shared/theme/css";

const props = withDefaults(defineProps<{ theme: Theme; title?: string; height?: number }>(), { title: "", height: 200 });

const sources = useAssetSources();
const vars = computed(() => themeVars(props.theme));
const bg = computed(() => {
  const t = props.theme;
  return backgroundLayers({ ...t, background: { ...t.background, image: { ...t.background.image, url: rebaseAsset(t.background.image.url, sources) } } });
});
const animated = computed(() => {
  const t = props.theme;
  if (t.background.type !== "animated") return null;
  const c = t.background.animated.colors;
  return { backgroundImage: `radial-gradient(circle at 20% 20%, ${c[0]} 0, transparent 55%), radial-gradient(circle at 80% 30%, ${c[1] ?? c[0]} 0, transparent 55%), radial-gradient(circle at 50% 90%, ${c[2] ?? c[0]} 0, transparent 60%)` };
});
const scale = computed(() => props.height / 200);
const cardStyle = computed(() => {
  const t = props.theme;
  const minimal = t.layout.mode === "minimal";
  return {
    background: minimal ? "transparent" : "var(--fw-card)",
    border: minimal || t.shape.borderWidth === 0 ? "none" : `${Math.max(1, t.shape.borderWidth)}px ${t.shape.cardBorderStyle} var(--fw-card-border)`,
    borderRadius: `${Math.min(t.shape.cardRadius, 18)}px`,
    boxShadow: minimal ? "none" : "var(--fw-card-shadow)",
    backdropFilter: t.shape.cardBlur ? `blur(${Math.min(t.shape.cardBlur, 14)}px)` : undefined,
  };
});
const inputStyle = computed(() => {
  const t = props.theme;
  const s = t.inputs.style;
  return {
    background: s === "underlined" ? "transparent" : s === "filled" || s === "soft" ? `color-mix(in srgb, ${t.colors.inputText} 7%, ${t.colors.inputBg})` : "var(--fw-input-bg)",
    border: s === "underlined" ? "none" : s === "filled" ? "1px solid transparent" : `${Math.max(1, Math.min(t.shape.borderWidth, 2))}px solid var(--fw-input-border)`,
    borderBottom: `${Math.max(1, Math.min(t.shape.borderWidth, 2))}px solid var(--fw-input-border)`,
    borderRadius: s === "underlined" ? "0" : `${Math.min(t.shape.inputRadius, 12)}px`,
  };
});
const buttonStyle = computed(() => {
  const t = props.theme;
  const st = t.buttons.style;
  const base: Record<string, string> = { borderRadius: `${Math.min(t.shape.buttonRadius, 99)}px`, textTransform: t.buttons.uppercase ? "uppercase" : "none" };
  if (st === "outline") Object.assign(base, { background: "transparent", color: t.colors.primary, border: `2px solid ${t.colors.primary}` });
  else if (st === "ghost") Object.assign(base, { background: "transparent", color: t.colors.primary, border: "none" });
  else if (st === "soft") Object.assign(base, { background: `color-mix(in srgb, ${t.colors.primary} 16%, transparent)`, color: t.colors.primary, border: "none" });
  else if (st === "gradient") Object.assign(base, { background: `linear-gradient(135deg, ${t.colors.primary}, color-mix(in srgb, ${t.colors.primary} 60%, #ffffff))`, color: t.colors.onPrimary, border: "none" });
  else Object.assign(base, { background: t.colors.primary, color: t.colors.onPrimary, border: "none" });
  if (t.buttons.shadow === "hard") base.boxShadow = `3px 3px 0 ${t.colors.text}`;
  else if (t.buttons.shadow === "soft") base.boxShadow = `0 4px 12px -4px ${t.colors.primary}`;
  return base;
});
const chromeBar = computed(() => ["window", "window-retro", "terminal", "browser"].includes(props.theme.chrome.kind));

useHead(() => ({
  link: googleFontHrefs(props.theme, sources).map((href) => ({ rel: "stylesheet", href, key: `gf-${href}` })),
  style: fontFaceCss(props.theme, sources) ? [{ key: `ff-${props.theme.typography.customFonts.map((f) => f.url).join("|")}-${props.theme.typography.headingFont}`, textContent: fontFaceCss(props.theme, sources) }] : [],
}));
</script>

<template>
  <div class="theme-swatch" :style="{ ...vars, height: `${height}px` }" role="img" :aria-label="`Preview of the ${theme.name} theme`">
    <div class="ts-bg" :style="bg.base" />
    <div v-if="bg.image" class="ts-bg" :style="bg.image" />
    <div v-if="animated" class="ts-bg" :style="animated" />
    <div v-if="bg.overlay" class="ts-bg" :style="bg.overlay" />
    <div class="ts-inner" :style="{ transform: `scale(${scale})` }" :class="{ center: theme.layout.align === 'center', split: theme.layout.mode === 'split' }">
      <div v-if="theme.layout.mode === 'split'" class="ts-split-panel" :style="{ background: theme.colors.primary }" />
      <div class="ts-card" :style="cardStyle">
        <div v-if="chromeBar" class="ts-bar" :class="theme.chrome.kind">
          <span class="ts-dots"><i /><i /><i /></span>
          <span class="ts-bar-title">{{ theme.chrome.title || title || "Form" }}</span>
        </div>
        <div class="ts-content">
          <div v-if="theme.progress.kind !== 'none'" class="ts-progress"><span /></div>
          <div class="ts-title">{{ title || theme.name }}</div>
          <div class="ts-label">What's your name?</div>
          <div class="ts-input" :style="inputStyle">Orpheus</div>
          <div class="ts-choices">
            <span class="ts-choice on" :style="{ borderRadius: `${Math.min(theme.shape.inputRadius, 12)}px` }"><b />Yes</span>
            <span class="ts-choice" :style="{ borderRadius: `${Math.min(theme.shape.inputRadius, 12)}px` }"><b />No</span>
          </div>
          <div class="ts-btn-row" :class="`align-${theme.buttons.align}`">
            <span class="ts-btn" :style="buttonStyle">Submit</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.theme-swatch {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  width: 100%;
}
.ts-bg {
  position: absolute;
  inset: 0;
  z-index: -1;
}
.ts-inner {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 200px;
  transform-origin: top left;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px 18px;
}
.ts-inner.split {
  padding: 0;
  justify-content: flex-end;
}
.ts-split-panel {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 40%;
  opacity: 0.85;
}
.ts-inner.split .ts-card {
  width: 58%;
  height: 100%;
  border-radius: 0 !important;
  box-shadow: none !important;
}
.ts-card {
  width: min(250px, 92%);
  overflow: hidden;
  color: var(--fw-text);
  font-family: var(--fw-body-font);
}
.ts-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 16px;
  padding: 0 6px;
  background: var(--fw-bar-bg);
  color: var(--fw-bar-text);
  font-size: 8px;
  font-weight: 600;
}
.ts-bar.window-retro .ts-dots {
  order: 2;
  margin-left: auto;
}
.ts-dots {
  display: inline-flex;
  gap: 3px;
}
.ts-dots i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.6;
}
.ts-bar.window-retro .ts-dots i {
  border-radius: 1px;
}
.ts-bar-title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.ts-content {
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.ts-inner.center .ts-content {
  text-align: center;
  align-items: center;
}
.ts-progress {
  height: 3px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--fw-text) 12%, transparent);
  overflow: hidden;
  width: 100%;
}
.ts-progress span {
  display: block;
  width: 40%;
  height: 100%;
  background: var(--fw-primary);
}
.ts-title {
  font-family: var(--fw-heading-font);
  font-weight: var(--fw-heading-weight);
  text-transform: var(--fw-heading-transform);
  font-size: 15px;
  line-height: 1.15;
  letter-spacing: var(--fw-letter-spacing);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  max-width: 100%;
}
.ts-label {
  font-size: 9px;
  font-weight: 600;
  margin-top: 2px;
}
.ts-input {
  font-size: 9px;
  padding: 4px 6px;
  color: var(--fw-input-text);
  width: 100%;
  text-align: left;
}
.ts-choices {
  display: flex;
  gap: 4px;
  width: 100%;
}
.ts-choice {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  padding: 3px 5px;
  border: 1px solid var(--fw-input-border);
  background: var(--fw-input-bg);
  color: var(--fw-input-text);
}
.ts-choice b {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: 1px solid var(--fw-input-border);
}
.ts-choice.on {
  border-color: var(--fw-primary);
  background: color-mix(in srgb, var(--fw-primary) 12%, var(--fw-input-bg));
}
.ts-choice.on b {
  background: var(--fw-primary);
  border-color: var(--fw-primary);
}
.ts-btn-row {
  display: flex;
  width: 100%;
  margin-top: 3px;
}
.ts-btn-row.align-center {
  justify-content: center;
}
.ts-btn-row.align-right {
  justify-content: flex-end;
}
.ts-btn-row.align-stretch .ts-btn {
  flex: 1;
  text-align: center;
}
.ts-btn {
  font-size: 9px;
  font-weight: 700;
  padding: 4px 12px;
}
</style>
