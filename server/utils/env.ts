// Configuration, read from the environment at runtime so one built image works anywhere.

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
      baseUrl: (process.env.HCA_BASE_URL ?? "https://auth.hackclub.com").replace(/\/$/, ""),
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
    return {
      apiKey: process.env.ANTHROPIC_API_KEY ?? "",
      model: process.env.AI_MODEL || "claude-opus-5-5",
      effort: (process.env.AI_EFFORT || "medium") as "low" | "medium" | "high" | "xhigh" | "max",
    };
  },
  get githubToken() {
    return process.env.GITHUB_TOKEN ?? "";
  },
  get slackBotToken() {
    return process.env.SLACK_BOT_TOKEN ?? "";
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
    return { siteKey: process.env.TURNSTILE_SITE_KEY ?? "", secret: process.env.TURNSTILE_SECRET_KEY ?? "" };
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
