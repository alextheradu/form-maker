import type { AssetSources } from "#shared/theme/css";

/** External hosts the browser loads from, set at runtime with NUXT_PUBLIC_* variables (see .env.example). */
export function useAssetSources(): AssetSources {
  const pub = useRuntimeConfig().public;
  return { fonts: pub.fontsUrl, hackclubAssets: pub.hackclubAssetsUrl };
}
