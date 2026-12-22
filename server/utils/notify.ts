// Everything that leaves the app when a response changes: Slack DMs and channel posts, emails and
// webhooks. Failures are logged and recorded, never thrown at the person submitting.

import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import nodemailer, { type Transporter } from "nodemailer";
import { responseEvents, webhookDeliveries, type Form, type FormVersion, type Response, type User } from "../db/schema";
import { allFields } from "../../shared/forms/logic";
import { toIcs } from "../../shared/forms/schedule";
import { displayAnswer, exportValue, isInput } from "../../shared/forms/fields";
import { answerLookup, defaultMessage, renderMessage, renderPlain, type MessageCtx } from "../../shared/forms/messages";
import { STATUS_LABEL, type FileRef, type FormDefinition, type MessageKind, type ScheduleValue, type WebhookEvent } from "../../shared/forms/types";

// ---------- Slack ----------

/** People's own words can't become mentions or links. */
export const slackText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function slackPost(form: Form, bot: SlackBot | null, text: string) {
  const s = form.settings;
  if (s.slackWebhookUrl) {
    const res = await fetch(s.slackWebhookUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Slack webhook ${res.status}`);
  }
  if (s.slackChannelId && bot) await bot.post(s.slackChannelId, text);
}

type Outgoing = { template: string; ctx: MessageCtx; subject: string };
/** Their Slack name, only looked up for messages that use it. */
const withSlackName = async (template: string, ctx: MessageCtx, bot: SlackBot | null): Promise<MessageCtx> => (/\{slack\}/.test(template) && ctx.slackId && bot ? { ...ctx, slackName: await bot.nameOf(ctx.slackId) } : ctx);
/** What a message can say about someone besides their name. */
const about = (form: Form, def: FormDefinition, r: Response, files: Map<string, FileRef>) => ({
  email: r.snapshot?.email ?? null,
  slackId: r.snapshot?.slackId ?? null,
  answer: answerLookup(form.definition, def, r.answers, files),
});
/** Reaches someone on Slack, or by email when there's no bot or Slack didn't work. Says how it went. */
async function reach(bot: SlackBot | null, r: Response, m: Outgoing): Promise<{ via: "slack" | "email" | null; lines: string[] }> {
  const lines: string[] = [];
  if (bot && r.snapshot?.slackId) {
    try {
      await bot.dm(r.snapshot.slackId, renderMessage(m.template, m.ctx));
      return { via: "slack", lines: ["Sent them a Slack DM"] };
    } catch (e) {
      lines.push(`Slack DM failed: ${(e as Error).message}`);
    }
  }
  if (r.snapshot?.email && emailEnabled()) {
    try {
      await sendEmail(r.snapshot.email, m.subject, renderPlain(m.template, await withSlackName(m.template, m.ctx, bot)));
      return { via: "email", lines: [...lines, "Emailed them"] };
    } catch (e) {
      lines.push(`Email failed: ${(e as Error).message}`);
    }
  }
  return { via: null, lines: lines.length ? lines : ["Couldn't notify them: no Slack bot or email to reach them with"] };
}

// ---------- email ----------

let mailer: Transporter | null = null;
export const emailEnabled = () => !!(env.smtp.url && env.smtp.from);
type Attachment = { filename: string; content: string; contentType: string };
export async function sendEmail(to: string | string[], subject: string, text: string, attachments: Attachment[] = []) {
  if (!emailEnabled()) return false;
  mailer ??= nodemailer.createTransport(env.smtp.url);
  await mailer.sendMail({ from: env.smtp.from, to, subject, text, attachments });
  return true;
}

// ---------- shared bits ----------

export const adminLink = (form: Form, r: Response) => `${env.baseUrl}/forms/${form.id}/results?r=${r.id}`;
export const formLink = (form: Pick<Form, "slug">) => `${env.baseUrl}/f/${form.slug}`;

export function answerLines(def: FormDefinition, r: Response, files: Map<string, FileRef>, limit = 40) {
  return allFields(def)
    .filter((f) => isInput(f.type) && r.answers[f.id] !== undefined)
    .slice(0, limit)
    .map((f) => `${f.label.replace(/\{\{[^}]+\}\}/g, "…")}: ${displayAnswer(f, r.answers[f.id], files)}`);
}

async function recordEvent(responseId: string, kind: string, body: string | null, meta: Record<string, unknown>, actorId: string | null = null) {
  await db.insert(responseEvents).values({ responseId, actorId, kind, body, meta }).catch((e) => console.error("[notify] couldn't record event", e));
}

// ---------- webhooks ----------

export function webhookPayload(event: WebhookEvent, form: Form, def: FormDefinition, r: Response) {
  const fields = allFields(def).filter((f) => isInput(f.type));
  return {
    event,
    form: { id: form.id, slug: form.slug, title: form.title },
    response: {
      id: r.id,
      status: r.status,
      submittedAt: r.submittedAt,
      updatedAt: r.updatedAt,
      score: r.score,
      decisionNote: r.decisionNote,
      respondent: r.snapshot,
      answers: Object.fromEntries(fields.filter((f) => r.answers[f.id] !== undefined).map((f) => [f.ref ?? f.id, exportValue(f, r.answers[f.id])])),
      answersById: r.answers,
      variables: r.meta.variables ?? {},
      urlParams: r.meta.url ?? {},
    },
  };
}

export async function deliverWebhook(form: Form, hook: { url: string; secret?: string }, event: string, payload: unknown, responseId: string | null) {
  const body = JSON.stringify(payload);
  const started = Date.now();
  const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": "Formwork-Webhooks/1", "X-Formwork-Event": event, "X-Formwork-Delivery": crypto.randomUUID() };
  if (hook.secret) headers["X-Formwork-Signature"] = `sha256=${createHmac("sha256", hook.secret).update(body).digest("hex")}`;
  let status: number | null = null;
  let error: string | null = null;
  try {
    const { res } = await safeFetch(hook.url, { method: "POST", headers, body, timeoutMs: 10_000, maxBytes: 64 * 1024 });
    status = res.status;
    if (!res.ok) error = `HTTP ${res.status}`;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  await db
    .insert(webhookDeliveries)
    .values({ formId: form.id, responseId, url: hook.url, event, status, ok: !error, error, durationMs: Date.now() - started })
    .catch(() => {});
  return { ok: !error, status, error };
}

async function fireWebhooks(form: Form, event: WebhookEvent, def: FormDefinition, r: Response) {
  const hooks = form.settings.webhooks.filter((w) => w.enabled && w.events.includes(event));
  if (!hooks.length) return;
  const payload = webhookPayload(event, form, def, r);
  await Promise.all(hooks.map((h) => deliverWebhook(form, h, event, payload, r.id)));
}

/** Calendar files for any time that was booked. */
function invites(form: Form, def: FormDefinition, r: Response): Attachment[] {
  return allFields(def).flatMap((f) => {
    const v = f.type === "schedule" ? (r.answers[f.id] as ScheduleValue | undefined) : undefined;
    if (!v) return [];
    return [{ filename: "invite.ics", contentType: "text/calendar; charset=utf-8", content: toIcs({ ...v, uid: `${r.id}-${f.id}@formwork`, title: form.title, location: f.schedule?.location }) }];
  });
}

// ---------- what happens on submit ----------

export async function onSubmitted(form: Form, version: FormVersion, r: Response, user: User | null, files: Map<string, FileRef>, firstSubmit: boolean) {
  const def = version.definition;
  const s = form.settings;
  const tasks: Promise<unknown>[] = [];
  const who = r.snapshot?.name ?? r.snapshot?.email ?? "Someone";
  const event: WebhookEvent = firstSubmit ? "response.submitted" : "response.updated";

  const bot = firstSubmit && (s.slackChannelId || s.notifyOnSubmit) ? await slackBot(form.id) : null;

  tasks.push(fireWebhooks(form, event, def, r), runIntegrations(form, def, r, files, firstSubmit));

  const ctx = { name: r.snapshot?.name ?? null, form: form.title, reviewerSlackId: null, note: null, link: formLink(form), ...about(form, def, r, files) };
  if (firstSubmit) {
    // Team channel / inbox
    if (s.slackWebhookUrl || s.slackChannelId) {
      const lines = answerLines(def, r, files, 6).map((l) => slackText(l)).map((l) => `• ${l.length > 200 ? `${l.slice(0, 200)}…` : l}`);
      tasks.push(slackPost(form, bot, `New response to *${slackText(form.title)}* from ${slackText(who)}\n${lines.join("\n")}\n<${adminLink(form, r)}|Open it>`).catch((e) => console.error("[notify] slack channel", e.message)));
    }
    if (s.notifyEmails.length) {
      tasks.push(
        sendEmail(s.notifyEmails, `New response: ${form.title}`, `${who} filled in ${form.title}.\n\n${answerLines(def, r, files).join("\n")}\n\nOpen it: ${adminLink(form, r)}`, invites(form, def, r)).catch((e) =>
          console.error("[notify] owner email", e.message),
        ),
      );
    }
    // The person who sent it. The confirmation email below already covers people without Slack.
    if (s.notifyOnSubmit && (bot || !s.emailConfirmation.enabled)) {
      const template = s.messages.received ?? defaultMessage("received");
      const target = s.emailConfirmation.enabled && r.snapshot ? { ...r, snapshot: { ...r.snapshot, email: null } } : r;
      const text = renderMessage(template, ctx);
      tasks.push(
        reach(bot, target, { template, ctx, subject: `${form.title}: we got your response` }).then(async ({ via, lines }) => {
          if (via) await recordEvent(r.id, "notify", text, { kind: "received", via });
          else console.error("[notify] received message:", lines.join("; "));
        }),
      );
    }
    const ec = s.emailConfirmation;
    if (ec.enabled) {
      const fieldEmail = ec.fieldId ? r.answers[ec.fieldId] : undefined;
      const to = typeof fieldEmail === "string" ? fieldEmail : (user?.email ?? r.snapshot?.email);
      if (to) {
        const send = async () => {
          const uses = `${ec.subject}${ec.body}`;
          const filled = await withSlackName(uses, ctx, uses.includes("{slack}") ? (bot ?? (await slackBot(form.id))) : null);
          const body = renderPlain(ec.body, filled) + (ec.includeAnswers ? `\n\n${answerLines(def, r, files).join("\n")}` : "");
          await sendEmail(to, renderPlain(ec.subject, filled).replace(/\s+/g, " "), body, invites(form, def, r));
        };
        tasks.push(send().catch((e) => console.error("[notify] confirmation email", e.message)));
      }
    }
  }
  await Promise.all(tasks);
}

// ---------- decisions ----------

/** Tells them about a decision (Slack DM first, email as fallback) and runs accept actions. Returns lines for the timeline. */
export async function onDecided(form: Form, version: FormVersion, r: Response, kind: MessageKind, reviewer: User, notify: boolean): Promise<string[]> {
  const s = form.settings;
  const lines: string[] = [];
  const tasks: Promise<unknown>[] = [fireWebhooks(form, "response.decided", version.definition, r)];
  const ctx = { name: r.snapshot?.name ?? null, form: form.title, reviewerSlackId: reviewer.slackId, reviewerName: reviewer.name, note: r.decisionNote, link: formLink(form), ...about(form, version.definition, r, await filesFor(r.id)) };
  const template = s.messages[kind] ?? defaultMessage(kind);
  const invites = kind === "accepted" ? s.acceptSlackChannels : [];
  const bot = notify || invites.length ? await slackBot(form.id) : null;
  if (notify) tasks.push(reach(bot, r, { template, ctx, subject: `${form.title}: ${STATUS_LABEL[r.status]}` }).then((res) => lines.push(...res.lines)));
  if (invites.length) {
    if (!bot) lines.push("Couldn't add them to Slack channels: this form has no Slack bot");
    else if (!r.snapshot?.slackId) lines.push("Couldn't add them to Slack channels: no Slack ID");
    else
      for (const ch of invites)
        tasks.push(
          bot
            .invite(ch, r.snapshot.slackId)
            .then(() => lines.push(`Added them to Slack channel ${ch}`))
            .catch((e) => lines.push(`Couldn't add them to ${ch}: ${e.message}`)),
        );
  }
  await Promise.all(tasks);
  return lines;
}

export async function onWithdrawn(form: Form, version: FormVersion, r: Response) {
  await fireWebhooks(form, "response.withdrawn", version.definition, r);
}

export async function filesFor(responseId: string): Promise<Map<string, FileRef>> {
  const { files } = await import("../db/schema");
  const rows = await db.select({ id: files.id, name: files.name, size: files.size, mime: files.mime }).from(files).where(eq(files.responseId, responseId));
  return new Map(rows.map((f) => [f.id, f]));
}
