// Slack bots. Each form connects its own; there's no shared one.

import { and, eq } from "drizzle-orm";
import { integrations } from "../db/schema";
import type { SlackConfig } from "../../shared/integrations";

const EXPLAIN: Record<string, string> = {
  not_in_channel: "The bot isn't in that channel. Invite it there first",
  channel_not_found: "The bot can't find that channel. If it's private, invite the bot first",
  is_archived: "That channel is archived",
  invalid_auth: "Slack doesn't accept the bot's token anymore. Connect it again",
  token_revoked: "The bot's token was revoked. Connect it again",
  account_inactive: "The bot was removed from the workspace. Connect it again",
  missing_scope: "The bot is missing a permission. Add it in Slack, reinstall the app, and connect it again",
  user_not_found: "They aren't in the bot's workspace",
  users_not_found: "They aren't in the bot's workspace",
  cannot_dm_bot: "That's a bot",
  cant_invite_self: "That's the bot itself",
};

async function call(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`${env.slackApiUrl}/${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": method === "users.info" ? "application/x-www-form-urlencoded" : "application/json; charset=utf-8" },
    // Slack only takes JSON for methods that change something.
    body: method === "users.info" ? new URLSearchParams(body as Record<string, string>) : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; team?: string; user?: string | { name?: string; profile?: { display_name?: string } } };
  if (!json.ok) throw Object.assign(new Error(EXPLAIN[json.error ?? ""] ?? `Slack said ${json.error ?? `HTTP ${res.status}`}`), { code: json.error });
  return { ...json, scopes: (res.headers.get("x-oauth-scopes") ?? "").split(",").map((s) => s.trim()) };
}

/** Who a token belongs to. Throws if it doesn't work or can't send messages. */
export async function slackIdentity(token: string): Promise<SlackConfig> {
  const me = await call(token, "auth.test", {}).catch((e: Error & { code?: string }) => {
    throw new Error(e.code === "invalid_auth" ? "Slack didn't accept that token" : e.message);
  });
  if (!me.scopes.includes("chat:write")) throw new Error("That bot can't send messages. Give it the chat:write permission and reinstall it");
  return { team: me.team ?? "", bot: typeof me.user === "string" ? me.user : "", canInvite: me.scopes.includes("channels:manage") || me.scopes.includes("channels:write.invites") };
}

export type SlackBot = { post: (channel: string, text: string) => Promise<void>; dm: (slackId: string, text: string) => Promise<void>; invite: (channel: string, slackId: string) => Promise<void>; nameOf: (slackId: string) => Promise<string | null> };

/** The form's bot, or null if it has none. Problems are kept for the Integrate tab to show. */
export async function slackBot(formId: string): Promise<SlackBot | null> {
  const [row] = await db
    .select()
    .from(integrations)
    .where(and(eq(integrations.formId, formId), eq(integrations.type, "slack")))
    .limit(1);
  if (!row) return null;
  const note = (lastError: string | null) => db.update(integrations).set({ lastError, lastRunAt: new Date() }).where(eq(integrations.id, row.id));
  const run = async (method: string, body: Record<string, unknown>) => {
    try {
      await call(unseal(row.secret), method, body);
      await note(null);
    } catch (e) {
      const { code, message } = e as Error & { code?: string };
      if (code === "already_in_channel") return;
      // One person not being on Slack doesn't mean the bot is broken.
      if (!/users?_not_found|cannot_dm_bot/.test(code ?? "")) await note(message);
      throw e;
    }
  };
  return {
    post: (channel, text) => run("chat.postMessage", { channel, text, unfurl_links: false }),
    dm: (slackId, text) => run("chat.postMessage", { channel: slackId, text, unfurl_links: false, unfurl_media: false }),
    invite: (channel, slackId) => run("conversations.invite", { channel, users: slackId }),
    // Needs users:read, which bots connected earlier may not have. Not knowing is fine.
    nameOf: async (slackId) => {
      const { user } = await call(unseal(row.secret), "users.info", { user: slackId }).catch(() => ({ user: undefined }));
      return typeof user === "object" ? user.profile?.display_name || user.name || null : null;
    },
  };
}
