// Checks an account actually works before it's saved, so mistakes show up right away.
import { cleanStripeConfig, DISCORD_WEBHOOK, SLACK_BOT_TOKEN, STRIPE_SECRET, type IntegrationConfig, type IntegrationType } from "../../shared/integrations";

const bad = (statusMessage: string) => createError({ statusCode: 400, statusMessage });

/** Returns the config to save: for Slack that's whose bot it turned out to be. */
export async function checkCredentials(type: IntegrationType, config: IntegrationConfig | null, secret: string): Promise<IntegrationConfig> {
  if (!secret || secret.length > 2000) throw bad({ airtable: "Paste an Airtable token", slack: "Paste the bot's token", discord: "Paste a webhook URL from Discord", stripe: "Paste your Stripe secret key", calendar: "Paste the calendar's address" }[type]);
  if (type === "discord" && !DISCORD_WEBHOOK.test(secret)) throw bad("Paste a webhook URL from Discord (it starts with https://discord.com/api/webhooks/)");
  if (type === "slack") {
    if (/^xox[pe]/.test(secret)) throw bad("That's a user token, which would post as you. Use the Bot User OAuth Token, which starts with xoxb-");
    if (!SLACK_BOT_TOKEN.test(secret)) throw bad("Bot tokens start with xoxb-");
    return slackIdentity(secret).catch((e: Error) => {
      throw bad(e.message);
    });
  }
  if (type === "airtable" && !config) throw bad("Pick a base and a table");
  if (type === "stripe") {
    const keys = cleanStripeConfig(config);
    if (!keys) throw bad("The publishable key starts with pk_test_ or pk_live_");
    if (!STRIPE_SECRET.test(secret)) throw bad("The secret key starts with sk_ or rk_");
    if (keys.publishableKey.includes("_test_") !== secret.includes("_test_")) throw bad("Use two test keys or two live keys, not one of each");
    await stripe(secret, "/payment_intents?limit=1").catch((e: Error) => {
      throw bad(e.message);
    });
  }
  if (type === "calendar")
    await fetchCalendar(secret).catch((e: Error) => {
      throw bad(`Couldn't read that calendar: ${e.message}`);
    });
  return config!;
}
