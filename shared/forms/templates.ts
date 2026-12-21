// Starting points for new forms. Ids are made fresh each time a template is used.

import { newField, newId, opt } from "./fields";
import { DEFAULT_SETTINGS, type FieldType, type FormDefinition, type FormField, type FormSettings } from "./types";

export const TEMPLATES = [
  { key: "blank", label: "Blank", description: "Start from nothing" },
  { key: "ysws", label: "YSWS project submission", description: "Repo, demo, screenshots, Hack Club identity" },
  { key: "application", label: "Application", description: "Reviewed, with scored questions" },
  { key: "signup", label: "Event sign-up", description: "Names, time zones, availability" },
  { key: "survey", label: "Feedback survey", description: "Ratings and NPS, no decisions" },
  { key: "contact", label: "Contact form", description: "Name, email, message" },
  { key: "quiz", label: "Quiz", description: "Scored answers, result page" },
  { key: "order", label: "Order form", description: "Quantities and a calculated total" },
] as const;
export type TemplateKey = (typeof TEMPLATES)[number]["key"];

type Seed = { title: string; description: string; definition: FormDefinition; settings: Partial<FormSettings> };

const f = (type: FieldType, props: Partial<FormField> = {}): FormField => ({ ...newField(type), ...props });
const page = (title: string | undefined, fields: FormField[], extra: Partial<FormDefinition["pages"][number]> = {}) => ({
  id: newId("p_"),
  ...(title ? { title } : {}),
  fields,
  ...extra,
});

export function fromTemplate(key: TemplateKey | string): Seed & { settings: FormSettings } {
  const seed = build(key);
  return { ...seed, settings: { ...DEFAULT_SETTINGS, ...seed.settings } };
}

function build(key: string): Seed {
  switch (key) {
    case "ysws": {
      return {
        title: "Ship your project",
        description: "Show us what you built. We'll review it and get back to you on Slack.",
        settings: { access: "signed_in", yswsOnly: true, oneResponse: false, allowEdits: true, allowWithdraw: true, reviewable: true, notifyOnSubmit: true, notifyOnDecision: true },
        definition: {
          pages: [
            page("About you", [
              f("short_text", { label: "Name", ref: "name", required: true, prefill: { source: "hca", value: "name", locked: true }, width: "half" }),
              f("email", { label: "Email", ref: "email", required: true, prefill: { source: "hca", value: "email", locked: true }, width: "half" }),
              f("hidden", { label: "Slack ID", ref: "slack_id", prefill: { source: "hca", value: "slack_id" } }),
              f("address", { label: "Shipping address", ref: "address", help: "Only used to send you your prize.", required: true, prefill: { source: "hca", value: "address" } }),
            ]),
            page("Your project", [
              f("short_text", { label: "Project name", ref: "project", required: true }),
              f("github", { label: "Code", ref: "repo", required: true, scored: true, rubric: "Is the code theirs, and does it do what they say?" }),
              f("url", { label: "Live demo", ref: "demo", required: true, help: "A link anyone can open and try.", scored: true }),
              f("file", { label: "Screenshots", ref: "screenshots", accept: "image/*", max: 5, maxSizeMb: 10 }),
              f("long_text", { label: "What did you build, and what was hard?", ref: "description", required: true, min: 50, scored: true, weight: 2 }),
              f("number", { label: "Hours spent", ref: "hours", min: 0, max: 1000, suffix: "hours" }),
            ]),
          ],
          endings: [{ id: newId("e_"), title: "Shipped!", body: "Thanks, {{name}}! We'll look at **{{project}}** soon and message you on Slack." }],
        },
      };
    }
    case "application": {
      return {
        title: "Apply to join the team",
        description: "Takes about five minutes.",
        settings: { access: "signed_in", oneResponse: true, allowEdits: true, allowWithdraw: true, reviewable: true, notifyOnSubmit: true, notifyOnDecision: true },
        definition: {
          pages: [
            page("About you", [
              f("short_text", { label: "What should we call you?", ref: "name", required: true, prefill: { source: "hca", value: "first_name" } }),
              f("timezone", { label: "What time zone are you in?", ref: "timezone", required: true }),
              f("availability", { label: "When are you usually free?", ref: "availability", help: "In your own time zone.", min: 2 }),
            ]),
            page("Why you", [
              f("long_text", { label: "Why do you want to join?", ref: "why", required: true, min: 40, scored: true, weight: 2, rubric: "Specific, genuine reasons beat generic enthusiasm." }),
              f("long_text", { label: "Tell us about something you built or did that you're proud of.", ref: "proud", required: true, scored: true, rubric: "Look for ownership and follow-through." }),
              f("url", { label: "Portfolio or GitHub", ref: "portfolio" }),
              f("consent", { label: "Agreements", required: true, options: [opt("I'll respect the privacy of anything I see"), opt("I'll follow the Hack Club Code of Conduct")] }),
            ]),
          ],
        },
      };
    }
    case "signup": {
      return {
        title: "Sign up",
        description: "Tell us you're coming so we can plan.",
        settings: { access: "signed_in", oneResponse: true, allowEdits: true, notifyOnSubmit: true },
        definition: {
          pages: [
            page(undefined, [
              f("short_text", { label: "Name", ref: "name", required: true, prefill: { source: "hca", value: "name" } }),
              f("timezone", { label: "Time zone", ref: "timezone", required: true }),
              f("availability", { label: "When can you make it?", ref: "availability", required: true }),
              f("single_choice", { label: "Have you been to one before?", ref: "returning", options: [opt("Yes"), opt("No, first time!")], choiceStyle: "buttons" }),
              f("long_text", { label: "Anything we should know? (dietary needs, accessibility…)", ref: "notes" }),
            ]),
          ],
        },
      };
    }
    case "survey": {
      const nps = f("scale", { label: "How likely are you to recommend us to a friend?", ref: "nps", min: 0, max: 10, minLabel: "Not likely", maxLabel: "Very likely", required: true });
      const why = f("long_text", { label: "What's the main reason for your score?", ref: "reason" });
      const fix = f("long_text", { label: "What's one thing we should fix first?", ref: "fix" });
      return {
        title: "How's it going?",
        description: "Two minutes, totally optional. We read every answer.",
        settings: { access: "public" },
        definition: {
          welcome: { enabled: true, title: "How's it going?", body: "Two minutes, totally optional. We read every answer.", buttonLabel: "Let's go" },
          pages: [
            page(undefined, [
              nps,
              f("rating", { label: "How would you rate the experience overall?", ref: "rating", max: 5, icon: "star" }),
              { ...why },
              { ...fix, showIf: { match: "all", conditions: [{ source: nps.id, op: "lte", value: "6" }] } },
              f("multi_choice", { label: "What did you enjoy?", ref: "enjoyed", options: [opt("The people"), opt("Building things"), opt("The prizes"), opt("Learning")], allowOther: true }),
            ]),
          ],
        },
      };
    }
    case "contact": {
      return {
        title: "Get in touch",
        description: "We usually reply within a day.",
        settings: { access: "public", captcha: true },
        definition: {
          pages: [
            page(undefined, [
              f("short_text", { label: "Name", ref: "name", required: true, width: "half" }),
              f("email", { label: "Email", ref: "email", required: true, width: "half" }),
              f("dropdown", { label: "What's it about?", ref: "topic", options: [opt("A question"), opt("Feedback"), opt("Partnerships"), opt("Something else")] }),
              f("long_text", { label: "Message", ref: "message", required: true }),
            ]),
          ],
        },
      };
    }
    case "quiz": {
      const q1 = f("single_choice", { label: "What does HTML stand for?", ref: "q1", options: [opt("HyperText Markup Language"), opt("High Tech Modern Language"), opt("Home Tool Markup Language")] });
      q1.correct = [q1.options![0]!.id];
      const q2 = f("multi_choice", { label: "Which of these are programming languages?", ref: "q2", options: [opt("Python"), opt("Rust"), opt("JPEG"), opt("Go")] });
      q2.correct = [q2.options![0]!.id, q2.options![1]!.id, q2.options![3]!.id];
      const q3 = f("number", { label: "How many bits are in a byte?", ref: "q3" });
      q3.correct = ["8"];
      const pass = newId("e_");
      const fail = newId("e_");
      return {
        title: "Quick coding quiz",
        description: "Three questions. No pressure.",
        settings: { access: "public" },
        definition: {
          pages: [page(undefined, [q1, q2, q3])],
          endings: [
            { id: pass, title: "Nailed it!", body: "You scored **{{score}} / 3**.", showScore: true, showIf: { match: "all", conditions: [{ source: "score", op: "gte", value: "2" }] } },
            { id: fail, title: "Good try!", body: "You scored **{{score}} / 3**. Have another go?", showScore: true },
          ],
        },
      };
    }
    case "order": {
      const shirts = f("number", { label: "T-shirts ($20 each)", ref: "shirts", min: 0, max: 10, step: 1, width: "half" });
      const stickers = f("number", { label: "Sticker packs ($5 each)", ref: "stickers", min: 0, max: 20, step: 1, width: "half" });
      return {
        title: "Order merch",
        description: "Pick what you'd like. Your total updates as you go.",
        settings: { access: "public" },
        definition: {
          pages: [
            page(undefined, [
              f("short_text", { label: "Name", ref: "name", required: true, width: "half" }),
              f("email", { label: "Email", ref: "email", required: true, width: "half" }),
              shirts,
              stickers,
              f("statement", { label: "**Total: ${{v.total}}**", size: "lg" }),
              f("address", { label: "Ship to", ref: "address", required: true }),
            ]),
          ],
          variables: [{ id: newId("v_"), name: "total", formula: "shirts * 20 + stickers * 5" }],
          endings: [{ id: newId("e_"), title: "Order placed!", body: "Thanks {{name}}. Your total is **${{v.total}}**. We'll email {{email}} when it ships." }],
        },
      };
    }
    default:
      return {
        title: "Untitled form",
        description: "",
        settings: {},
        definition: { pages: [page(undefined, [])], endings: [{ id: newId("e_"), title: "Thank you!", body: "Your response has been recorded." }] },
      };
  }
}
