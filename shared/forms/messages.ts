// Messages sent to the person who filled it in (Slack DM, or email when Slack isn't available).
// Organizers pick a preset or write their own per form. Pure: the builder previews with the same
// renderer the server sends with. Adapted from cont.d.

import type { MessageKind } from "./types";

export const MESSAGE_KINDS: MessageKind[] = ["received", "accepted", "needs_info", "rejected"];

export const MESSAGE_LABEL: Record<MessageKind, string> = {
  received: "When we get it",
  accepted: "Accepted",
  needs_info: "Needs info",
  rejected: "Rejected",
};

export const PLACEHOLDERS = [
  { token: "{name}", help: "their first name" },
  { token: "{form}", help: "the form's title" },
  { token: "{reviewer}", help: "whoever decided (a Slack mention when we know them)" },
  { token: "{note}", help: "the reviewer's note, quoted (blank if none)" },
  { token: "{link}", help: "link back to the form" },
] as const;

export const PRESETS: Record<MessageKind, { key: string; label: string; text: string }[]> = {
  received: [
    { key: "thanks", label: "Thanks", text: "📬 Thanks, {name}! We got your response to *{form}*. We'll message you here once someone has looked at it." },
    { key: "survey", label: "No follow-up", text: "📬 Thanks for filling in *{form}*, {name}!" },
    { key: "brief", label: "Short", text: "📬 Got it: *{form}*." },
  ],
  accepted: [
    { key: "warm", label: "Warm", text: "✅ Hey {name}! Your response to *{form}* was accepted by {reviewer}.{note}" },
    { key: "welcome", label: "Welcome aboard", text: "🎉 Welcome in, {name}! {reviewer} accepted your application for *{form}*.{note}" },
    { key: "brief", label: "Short", text: "✅ *{form}*: accepted.{note}" },
  ],
  needs_info: [
    { key: "friendly", label: "Friendly", text: "✏️ Hey {name}, *{form}* needs a little more from you. Open {link} to update your answers.{note}" },
    { key: "specific", label: "Points at the note", text: "✏️ {reviewer} had a question about your answers to *{form}*:{note}\nUpdate them at {link} whenever you're ready." },
    { key: "brief", label: "Short", text: "✏️ *{form}*: we need a bit more info. {link}{note}" },
  ],
  rejected: [
    { key: "kind", label: "Kind", text: "Hey {name}, thanks for filling in *{form}*. We can't accept it this time.{note}" },
    { key: "encouraging", label: "Encouraging", text: "Thanks for applying, {name}! It's a no for *{form}* this round, but please try again next time.{note}" },
    { key: "brief", label: "Short", text: "❌ *{form}*: not accepted.{note}" },
  ],
};

export const defaultMessage = (k: MessageKind) => PRESETS[k][0]!.text;
export const MESSAGE_LIMIT = 1500;

export type MessageCtx = { name: string | null; form: string; reviewerSlackId: string | null; reviewerName?: string | null; note: string | null; link: string };

/** Slack treats these three as markup; values people typed must not become mentions or links. */
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Slack mrkdwn version. */
export function renderMessage(template: string, c: MessageCtx) {
  const first = c.name?.trim().split(/\s+/)[0] ?? "";
  const note = c.note?.trim() ? `\n${c.note.trim().split("\n").map((l) => `> ${escape(l)}`).join("\n")}` : "";
  const reviewer = c.reviewerSlackId ? `<@${c.reviewerSlackId}>` : escape(c.reviewerName ?? "an organizer");
  return template
    .slice(0, MESSAGE_LIMIT)
    .replace(/\{name\}/g, escape(first || "there"))
    .replace(/\{form\}/g, escape(c.form))
    .replace(/\{reviewer\}/g, reviewer)
    .replace(/\{note\}/g, note)
    .replace(/\{link\}/g, c.link)
    .trim();
}

/** Plain-text version, for email. */
export function renderPlain(template: string, c: MessageCtx) {
  const first = c.name?.trim().split(/\s+/)[0] ?? "";
  const note = c.note?.trim() ? `\n\n"${c.note.trim()}"` : "";
  return template
    .slice(0, MESSAGE_LIMIT)
    .replace(/\{name\}/g, first || "there")
    .replace(/\{form\}/g, c.form)
    .replace(/\{reviewer\}/g, c.reviewerName ?? "an organizer")
    .replace(/\{note\}/g, note)
    .replace(/\{link\}/g, c.link)
    .replace(/\*([^*\n]+)\*/g, "$1")
    .trim();
}
