// Accounts a form is connected to: places responses go (Airtable, Discord) and services fields use
// (Airtable records, Stripe, a calendar). Shared between the Integrate tab, the editor and the server.

export const INTEGRATION_TYPES = ["airtable", "slack", "discord", "stripe", "calendar"] as const;
export type IntegrationType = (typeof INTEGRATION_TYPES)[number];

/** What an Airtable column is filled with: a question's id, or something about the response itself. */
export const RESPONSE_COLUMNS = [
  { key: "meta:submitted_at", label: "Submitted at" },
  { key: "meta:response_id", label: "Response ID" },
  { key: "meta:name", label: "Respondent name" },
  { key: "meta:email", label: "Respondent email" },
  { key: "meta:slack_id", label: "Respondent Slack ID" },
  { key: "meta:score", label: "Quiz score" },
  { key: "meta:link", label: "Link to the response" },
] as const;

/** Without a table it only feeds record pickers, and responses aren't sent anywhere. */
export type AirtableConfig = {
  baseId: string;
  baseName: string;
  tableId: string;
  tableName: string;
  /** Airtable field id or name -> what goes in it (a question id or a RESPONSE_COLUMNS key). */
  mapping: { column: string; source: string; linked?: boolean }[];
};
export type DiscordConfig = { mention: string; includeAnswers: boolean };
/** The publishable key goes to the browser by design; the secret key is stored encrypted. */
export type StripeConfig = { publishableKey: string };
export type CalendarConfig = { name: string };
/** Read from Slack when the bot is connected, never typed in. */
export type SlackConfig = { team: string; bot: string; canInvite: boolean };
export type IntegrationConfig = AirtableConfig | SlackConfig | DiscordConfig | StripeConfig | CalendarConfig;

export type IntegrationView = {
  id: string;
  type: IntegrationType;
  config: IntegrationConfig;
  enabled: boolean;
  lastRunAt: string | null;
  lastError: string | null;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function cleanAirtableConfig(raw: unknown): AirtableConfig | null {
  const r = (raw ?? {}) as Partial<AirtableConfig>;
  const baseId = str(r.baseId, 40);
  const tableId = str(r.tableId, 40);
  if (!baseId && !tableId) return { baseId, tableId, baseName: "", tableName: "", mapping: [] };
  if (!/^app[A-Za-z0-9]{8,24}$/.test(baseId) || !/^tbl[A-Za-z0-9]{8,24}$/.test(tableId)) return null;
  const mapping = (Array.isArray(r.mapping) ? r.mapping : []).slice(0, 200).flatMap((m) => {
    const column = str(m?.column, 200);
    const source = str(m?.source, 60);
    return column && /^(f_[a-z0-9]{1,24}|meta:[a-z_]{1,30})$/.test(source) ? [{ column, source, ...(m?.linked === true ? { linked: true } : {}) }] : [];
  });
  return { baseId, tableId, baseName: str(r.baseName, 200), tableName: str(r.tableName, 200), mapping };
}

export function cleanDiscordConfig(raw: unknown): DiscordConfig {
  const r = (raw ?? {}) as Partial<DiscordConfig>;
  const mention = str(r.mention, 60);
  return { mention: /^(<@&?\d{5,25}>|@here|@everyone)$/.test(mention) ? mention : "", includeAnswers: r.includeAnswers !== false };
}

export const DISCORD_WEBHOOK = /^https:\/\/(?:[a-z]+\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/[\w-]+$/;

export const cleanStripeConfig = (raw: unknown): StripeConfig | null => {
  const publishableKey = str((raw as Partial<StripeConfig> | null)?.publishableKey, 300);
  return /^pk_(test|live)_\w{10,}$/.test(publishableKey) ? { publishableKey } : null;
};
export const STRIPE_SECRET = /^(sk|rk)_(test|live)_\w{10,}$/;
export const SLACK_BOT_TOKEN = /^xoxb-[\w-]{20,300}$/;
/** What the bot is allowed to do: post, message people, look up their Slack name, and invite them to channels. */
const SLACK_SCOPES = ["chat:write", "chat:write.public", "im:write", "users:read", "channels:manage", "groups:write"];
/** Opens Slack's "create an app" page with everything filled in. */
export const slackAppUrl = (name: string) =>
  `https://api.slack.com/apps?new_app=1&manifest_json=${encodeURIComponent(
    JSON.stringify({ display_information: { name: name.slice(0, 35) }, features: { bot_user: { display_name: name.slice(0, 35), always_online: true } }, oauth_config: { scopes: { bot: SLACK_SCOPES } }, settings: { org_deploy_enabled: false, socket_mode_enabled: false } }),
  )}`;
export const cleanCalendarConfig = (raw: unknown): CalendarConfig => ({ name: str((raw as Partial<CalendarConfig> | null)?.name, 100) || "Calendar" });

export const cleanConfig = (type: IntegrationType, raw: unknown): IntegrationConfig | null =>
  type === "airtable" ? cleanAirtableConfig(raw) : type === "slack" ? null : type === "discord" ? cleanDiscordConfig(raw) : type === "stripe" ? cleanStripeConfig(raw) : cleanCalendarConfig(raw);
