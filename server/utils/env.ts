// Configuration, read from the environment at runtime so one built image works anywhere.

/** A URL from the environment without its trailing slash, or the default. */
const url = (name: string, fallback: string) => (process.env[name]?.trim() || fallback).replace(/\/+$/, "");

const list = (v: string | undefined) =>
  (v ?? "")
    .split(/[\s,]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? "";
  },
  get pgliteDir() {
    return process.env.PGLITE_DIR ?? ".data/pglite";
  },
  get baseUrl() {
    return (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get appName() {
    return process.env.APP_NAME ?? "Formwork";
  },
  get hca() {
    return {
      clientId: process.env.HCA_CLIENT_ID ?? "",
      clientSecret: process.env.HCA_CLIENT_SECRET ?? "",
      baseUrl: url("HCA_BASE_URL", "https://auth.hackclub.com"),
    };
  },
  /** Slack IDs or emails who can see and manage every form. */
  get adminIds() {
    return list(process.env.ADMIN_IDS);
  },
  /** Slack IDs or emails allowed to create forms. Empty: anyone who signs in. */
  get allowedCreators() {
    return list(process.env.ALLOWED_CREATORS);
  },
  get ai() {
    const base = process.env.AI_BASE_URL?.trim() || "";
    // "openai" for OpenAI-compatible chat completions APIs (Hack Club AI, OpenRouter…); "anthropic" otherwise.
    const provider: "anthropic" | "openai" =
      process.env.AI_PROVIDER === "openai" || process.env.AI_PROVIDER === "anthropic"
        ? process.env.AI_PROVIDER
        : /ai\.hackclub\.com|openrouter\.ai|api\.openai\.com/.test(base)
          ? "openai"
          : "anthropic";
    const baseUrl = url("AI_BASE_URL", provider === "openai" ? "https://ai.hackclub.com/proxy/v1" : process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com");
    const known = [
      { host: "ai.hackclub.com", name: "Hack Club AI", keyUrl: "https://ai.hackclub.com" },
      { host: "openrouter.ai", name: "OpenRouter", keyUrl: "https://openrouter.ai/keys" },
      { host: "api.openai.com", name: "OpenAI", keyUrl: "https://platform.openai.com/api-keys" },
      { host: "api.anthropic.com", name: "Anthropic", keyUrl: "https://platform.claude.com/settings/keys" },
    ].find((k) => baseUrl.includes(k.host));
    return {
      provider,
      /** What people are asked for a key to, and where they get one. */
      name: process.env.AI_NAME || known?.name || "AI",
      keyUrl: url("AI_KEY_URL", known?.keyUrl ?? ""),
      /** Only used for admins without a key of their own. */
      apiKey: process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY || "",
      /** Anthropic API (or a gateway that speaks it), or an OpenAI-compatible base URL ending in /v1. */
      baseUrl,
      model: process.env.AI_MODEL || (provider === "openai" ? "anthropic/claude-opus-5.5" : "claude-opus-5-5"),
      effort: (process.env.AI_EFFORT || "medium") as "low" | "medium" | "high" | "xhigh" | "max",
    };
  },
  get githubToken() {
    return process.env.GITHUB_TOKEN ?? "";
  },
  /** GitHub endpoints the AI designer reads repos from (change them for GitHub Enterprise or a mirror). */
  get github() {
    return {
      web: url("GITHUB_URL", "https://github.com"),
      api: url("GITHUB_API_URL", "https://api.github.com"),
      raw: url("GITHUB_RAW_URL", "https://raw.githubusercontent.com"),
      codeload: url("GITHUB_CODELOAD_URL", "https://codeload.github.com"),
    };
  },
  get slackApiUrl() {
    return url("SLACK_API_URL", "https://slack.com/api");
  },
  get slackBotToken() {
    return process.env.SLACK_BOT_TOKEN ?? "";
  },
  /** Airtable's Web API. Change it for a proxy. */
  get airtableApiUrl() {
    return url("AIRTABLE_API_URL", "https://api.airtable.com/v0");
  },
  /** Stripe's API, and the script that draws its card form in the browser. */
  get stripe() {
    return { apiUrl: url("STRIPE_API_URL", "https://api.stripe.com/v1"), scriptUrl: url("STRIPE_JS_URL", "https://js.stripe.com/v3") };
  },
  get smtp() {
    return { url: process.env.SMTP_URL ?? "", from: process.env.SMTP_FROM ?? "" };
  },
  get s3() {
    return {
      endpoint: (process.env.S3_ENDPOINT ?? "").replace(/\/$/, ""),
      bucket: process.env.S3_BUCKET ?? "",
      region: process.env.S3_REGION || "auto",
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    };
  },
  get turnstile() {
    return {
      siteKey: process.env.TURNSTILE_SITE_KEY ?? "",
      secret: process.env.TURNSTILE_SECRET_KEY ?? "",
      verifyUrl: url("TURNSTILE_VERIFY_URL", "https://challenges.cloudflare.com/turnstile/v0/siteverify"),
      scriptUrl: url("TURNSTILE_SCRIPT_URL", "https://challenges.cloudflare.com/turnstile/v0/api.js"),
    };
  },
  get maxUploadMb() {
    const n = Number(process.env.MAX_UPLOAD_MB ?? 25);
    return Number.isFinite(n) && n > 0 ? n : 25;
  },
  /** Dev-only: sign in without Hack Club (never honored in production). */
  get devLogin() {
    return process.env.NODE_ENV !== "production" && process.env.DEV_LOGIN === "1";
  },
};
