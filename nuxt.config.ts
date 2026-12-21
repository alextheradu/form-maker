// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ["nuxt-auth-utils"],
  compatibilityDate: "2025-07-15",
  devtools: { enabled: false },
  css: ["~/assets/css/base.css", "~/assets/css/form.css"],

  typescript: {
    strict: true,
  },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", content: "#17171d" },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
    },
  },

  routeRules: {
    // Forms and embeds can be framed anywhere; the dashboard and builder only by this site.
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
  // nuxt-auth-utils seals sessions with a key derived from NUXT_APP_SECRET.
});
