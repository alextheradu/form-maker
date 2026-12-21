export default defineEventHandler(() => ({
  appName: env.appName,
  ai: !!env.ai.apiKey,
  slack: slackEnabled(),
  email: emailEnabled(),
  captcha: !!(env.turnstile.siteKey && env.turnstile.secret),
  maxUploadMb: env.maxUploadMb,
  hcaConfigured: !!(env.hca.clientId && env.hca.clientSecret),
  devLogin: env.devLogin,
}));
