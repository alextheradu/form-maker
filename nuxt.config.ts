// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ["@nuxt/ui", "nuxt-auth-utils"],
  compatibilityDate: "2025-07-15",
  devtools: { enabled: false },
  css: ["~/assets/css/main.css", "~/assets/css/form.css", "~/assets/css/editor.css"],

  // Inter is bundled, and icons come from installed Iconify packages: the app itself loads nothing
  // from third parties.
  ui: { fonts: false, colorMode: false },
  icon: {
    provider: "server",
    fallbackToApi: false,
    clientBundle: { scan: { globInclude: ["app/**/*.{vue,ts}", "shared/**/*.ts"] }, sizeLimitKb: 512 },
  },

  typescript: { strict: true },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", content: "#ffffff" },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
    },
  },

  routeRules: {
    // Forms and embeds can be framed anywhere; the dashboard and editor only by this site.
    "/**": { headers: { "content-security-policy": "frame-ancestors 'self'", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" } },
    "/embed/**": { headers: { "content-security-policy": "frame-ancestors *" } },
    "/f/**": { headers: { "content-security-policy": "frame-ancestors *" } },
    "/embed.js": { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" } },
  },

  // Browser-side hosts. Override at runtime with NUXT_PUBLIC_FONTS_URL / NUXT_PUBLIC_HACKCLUB_ASSETS_URL.
  runtimeConfig: {
    public: {
      fontsUrl: "https://fonts.googleapis.com",
      hackclubAssetsUrl: "https://assets.hackclub.com",
    },
  },

  // Server configuration is read from process.env at runtime (server/utils/env.ts), not baked in at build
  // time, so one image works with whatever variables Orchard (or anything else) passes in.
});
