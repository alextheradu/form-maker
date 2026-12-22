// Messages sent to the person who filled it in (Slack DM, or email when Slack isn't available).
// Organizers pick a preset or write their own per form. Pure: the builder previews with the same
// renderer the server sends with. Adapted from cont.d.

import { displayAnswer, isInput } from "./fields";
import { allFields } from "./logic";
import { stripMarkdown } from "./markdown";
import type { Answers, FileRef, FormDefinition, FormField, MessageKind } from "./types";

export const MESSAGE_KINDS: MessageKind[] = ["received", "accepted", "needs_info", "rejected"];

export const MESSAGE_LABEL: Record<MessageKind, string> = {
  received: "When we get it",
  accepted: "Accepted",
  needs_info: "Needs info",
  rejected: "Rejected",
};

export type MessageToken = { token: string; label: string; help?: string };
/** How a question's answer is written in a message. */
const answerKey = (f: Pick<FormField, "id" | "ref">) => f.ref || f.id;
const answerable = (f: FormField) => isInput(f.type) && f.type !== "password";

/** Everything that can be filled in, for the menu that opens on {. */
export function messageTokens(def: FormDefinition, o: { decision: boolean }): MessageToken[] {
  return [
    { token: "{slack}", label: "Slack username", help: "Mentions them on Slack" },
    { token: "{name}", label: "First name", help: "From their Hack Club account" },
    { token: "{full_name}", label: "Full name" },
    { token: "{email}", label: "Email" },
    { token: "{form}", label: "Form title" },
    { token: "{link}", label: "Link to the form" },
    ...(o.decision
      ? [
          { token: "{note}", label: "Reviewer's note", help: "Quoted on its own line, or nothing without one" },
          { token: "{reviewer}", label: "Reviewer", help: "Whoever decided" },
        ]
      : []),
    ...allFields(def).filter(answerable).map((f) => ({ token: `{answer.${answerKey(f)}}`, label: stripMarkdown(f.label) || "Untitled question", help: "Their answer" })),
  ];
}
const TOKEN = /\{(name|slack|full_name|email|form|reviewer|note|link|answer\.([\w-]+))\}/g;
/** Answers a message asks for that no question gives anymore. They'd come out blank. */
export const missingAnswers = (template: string, def: FormDefinition) => {
  const have = new Set(allFields(def).filter(answerable).flatMap((f) => [f.id, answerKey(f)]));
  return [...template.matchAll(TOKEN)].filter((m) => m[2] && !have.has(m[2])).map((m) => m[0]);
};
/** Looks answers up by the name they have now, or had when the response came in. */
export function answerLookup(now: FormDefinition, then: FormDefinition, answers: Answers, files?: Map<string, FileRef>) {
  return (key: string) => {
    const match = (def: FormDefinition) => allFields(def).find((f) => f.id === key || f.ref === key);
    const id = (match(now) ?? match(then))?.id;
    const f = allFields(then).find((x) => x.id === id);
    if (!f || !answerable(f) || answers[f.id] === undefined) return "";
    const text = displayAnswer(f, answers[f.id], files);
    return text.length > 500 ? `${text.slice(0, 500)}…` : text;
  };
}

export const PRESETS: Record<MessageKind, { key: string; label: string; text: string }[]> = {
  received: [
    { key: "thanks", label: "Thanks", text: "Thanks, {name}! We got your response to *{form}*. We'll message you here once someone has looked at it." },
    { key: "survey", label: "No follow-up", text: "Thanks for filling in *{form}*, {name}!" },
    { key: "brief", label: "Short", text: "Got it: *{form}*." },
  ],
  accepted: [
    { key: "warm", label: "Warm", text: "Hey {name}! Your response to *{form}* was accepted by {reviewer}.{note}" },
    { key: "welcome", label: "Welcome aboard", text: "Welcome in, {name}! {reviewer} accepted your application for *{form}*.{note}" },
    { key: "brief", label: "Short", text: "*{form}*: accepted.{note}" },
  ],
  needs_info: [
    { key: "friendly", label: "Friendly", text: "Hey {name}, *{form}* needs a little more from you. Open {link} to update your answers.{note}" },
    { key: "specific", label: "Points at the note", text: "{reviewer} had a question about your answers to *{form}*:{note}\nUpdate them at {link} whenever you're ready." },
    { key: "brief", label: "Short", text: "*{form}*: we need a bit more info. {link}{note}" },
  ],
  rejected: [
    { key: "kind", label: "Kind", text: "Hey {name}, thanks for filling in *{form}*. We can't accept it this time.{note}" },
    { key: "encouraging", label: "Encouraging", text: "Thanks for applying, {name}! It's a no for *{form}* this round, but please try again next time.{note}" },
    { key: "brief", label: "Short", text: "*{form}*: not accepted.{note}" },
  ],
};

export const defaultMessage = (k: MessageKind) => PRESETS[k][0]!.text;

export type MessageCtx = {
  name: string | null;
  email?: string | null;
  slackId?: string | null;
  /** Their name on Slack, for messages that don't go through Slack. */
  slackName?: string | null;
  form: string;
  reviewerSlackId: string | null;
  reviewerName?: string | null;
  note: string | null;
  link: string;
  answer?: (key: string) => string;
};

/** Slack treats these three as markup; values people typed must not become mentions or links. */
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const quoted = (note: string | null, each: (line: string) => string) => note!.trim().split("\n").map(each).join("\n");

/** Fills everything in at once, so nothing a person typed is itself taken for a fill-in. */
function fill(template: string, c: MessageCtx, how: { text: (s: string) => string; slack: string; reviewer: string; note: string }) {
  const values: Record<string, string> = {
    name: how.text(c.name?.trim().split(/\s+/)[0] || "there"),
    full_name: how.text(c.name?.trim() || "there"),
    email: how.text(c.email ?? ""),
    form: how.text(c.form),
    link: c.link,
    slack: how.slack,
    reviewer: how.reviewer,
    note: c.note?.trim() ? how.note : "",
  };
  return template.replace(TOKEN, (_, key: string, answer?: string) => (answer ? how.text(c.answer?.(answer) ?? "") : values[key]!)).trim();
}

/** Slack mrkdwn version. */
export const renderMessage = (template: string, c: MessageCtx) =>
  fill(template, c, {
    text: escape,
    slack: c.slackId ? `<@${c.slackId}>` : "there",
    reviewer: c.reviewerSlackId ? `<@${c.reviewerSlackId}>` : escape(c.reviewerName ?? "an organizer"),
    note: c.note ? `\n${quoted(c.note, (l) => `> ${escape(l)}`)}` : "",
  });

/** Plain-text version, for email. Without their Slack name it says "there", never their real name. */
export const renderPlain = (template: string, c: MessageCtx) =>
  fill(template.replace(/\*([^*\n]+)\*/g, "$1"), c, {
    text: (s) => s,
    slack: c.slackName ? `@${c.slackName}` : "there",
    reviewer: c.reviewerName ?? "an organizer",
    note: `\n\n"${c.note?.trim()}"`,
  });
