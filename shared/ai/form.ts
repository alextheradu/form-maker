// What an AI is told when it writes a form, for the server's writer and people's own agents.

import { NEEDS_SETUP } from "../forms/fields";
import { FIELD_TYPES } from "../forms/types";
import { arr, bool, en, num, obj, str } from "./schema";

const WRITABLE = FIELD_TYPES.filter((t) => !NEEDS_SETUP.has(t));

export const FORM_SCHEMA = obj({
  title: str(),
  description: str("One or two sentences shown under the title"),
  pages: arr(
    obj({
      title: str("Page title, or empty"),
      fields: arr(
        obj({
          type: en(WRITABLE),
          label: str("The question (or text for a statement block; markdown **bold** works)"),
          help: str("Help text under the question, or empty"),
          ref: str("Short snake_case name for the answer, e.g. email, project_name"),
          required: bool(),
          placeholder: str("or empty"),
          options: arr(str(), "Choices for single_choice/multi_choice/dropdown/multi_select/ranking, rows for matrix, statements for consent; otherwise empty"),
          columns: arr(str(), "Matrix or table columns; otherwise empty"),
          min: { anyOf: [num(), { type: "null" }], description: "scale: 0 or 1; number: minimum; multi_choice: min picks; otherwise null" },
          max: { anyOf: [num(), { type: "null" }], description: "scale: 5-10; rating: 3-10; number/slider: maximum; text: max length; otherwise null" },
          width: en(["full", "half", "third", "two_thirds", "quarter", "three_quarters"], "Put short related fields side by side; widths in a row should add up to a full row"),
          hcaPrefill: en(["none", "name", "first_name", "last_name", "email", "slack_id", "address", "phone", "birthday"], "Prefill from the person's Hack Club account when it fits (name, email, address…), else none"),
        }),
      ),
    }),
  ),
  endingTitle: str("Thank-you screen title"),
  endingBody: str("Thank-you screen text; can pipe answers like {{name}} using refs"),
  signIn: bool("Should people sign in with Hack Club to fill it in? (true for anything tied to a Hack Clubber, like project submissions)"),
  reviewable: bool("Will organizers accept/reject responses (applications), rather than just collect them (surveys)?"),
});

type AiField = {
  type: (typeof FIELD_TYPES)[number];
  label: string;
  help: string;
  ref: string;
  required: boolean;
  placeholder: string;
  options: string[];
  columns: string[];
  min: number | null;
  max: number | null;
  width: "full" | "half" | "third" | "two_thirds";
  hcaPrefill: string;
};
export type AiForm = { title: string; description: string; pages: { title: string; fields: AiField[] }[]; endingTitle: string; endingBody: string; signIn: boolean; reviewable: boolean };

export const FORM_RULES = `You write online forms for a form builder used by Hack Club (a nonprofit network of teen coders) and anyone else. Given a description, write a complete, well-organized form: clear friendly questions, sensible field types, required only where it matters, related short fields side by side (width half/third), logical pages for long forms (3-8 questions per page), and a warm thank-you screen. Use statement blocks for context where helpful. Field types: ${WRITABLE.join(", ")}. Use "github" for code repos, "file" for uploads, "scale" (min 0 max 10) for NPS, "rating" for stars, "availability" for weekly schedules, "timezone" for time zones, "address" for shipping, "consent" for agreements (options are the statements). For Hack Club programs, prefill name/email/address from the person's Hack Club account.`;

/** A prompt to paste into any agent, whose reply can be pasted back. */
export const formPrompt = (about: string) =>
  [FORM_RULES, `REQUEST: ${about.trim() || "Ask me what the form is for, then write it."}`, `Reply with the form as one JSON object in a code block, matching this JSON schema. I'll paste your reply into the form builder.\n\n${JSON.stringify(FORM_SCHEMA)}`].join("\n\n");
