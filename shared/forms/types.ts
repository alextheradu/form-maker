// Shared shapes for forms. Pure: imported by the database schema, the server and the browser.
// Answers are keyed by field id, which never changes, so old responses survive edits.

import type { ScheduleConfig, Slot } from "./schedule";

export const FIELD_TYPES = [
  // text
  "short_text",
  "long_text",
  "rich_text",
  "password",
  "email",
  "phone",
  "url",
  "number",
  // choice
  "single_choice",
  "multi_choice",
  "dropdown",
  "multi_select",
  "yes_no",
  "ranking",
  "matrix",
  "consent",
  // values
  "scale",
  "rating",
  "slider",
  "date",
  "time",
  "datetime",
  "date_range",
  "color",
  // rich inputs
  "file",
  "signature",
  "audio",
  "address",
  "location",
  "table",
  "github",
  "social",
  "submission_picker",
  "record_picker",
  "schedule",
  "payment",
  "timezone",
  "availability",
  "hidden",
  // layout (no answer)
  "heading",
  "statement",
  "banner",
  "image_block",
  "video",
  "pdf",
  "html",
  "section",
  "divider",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const CONDITION_OPS = [
  "equals",
  "not_equals",
  "includes",
  "not_includes",
  "answered",
  "not_answered",
  "contains",
  "not_contains",
  "starts_with",
  "gt",
  "gte",
  "lt",
  "lte",
] as const;
export type ConditionOp = (typeof CONDITION_OPS)[number];

/**
 * `source` is what the condition reads:
 * - a field id (`f_…`),
 * - a variable id (`v_…`),
 * - `score` (the quiz score),
 * - `hca:<key>` (the signed-in person's Hack Club identity, e.g. `hca:verification_status`),
 * - `url:<param>` (a query parameter on the form link).
 */
export type Condition = { source: string; op: ConditionOp; value?: string };
export type Match = "all" | "any";
/** Empty or missing conditions always hold. */
export type Rule = { match?: Match; conditions: Condition[] };

export type FieldOption = {
  id: string;
  label: string;
  /** Picture choice: shown above the label. */
  image?: string;
  /** Quiz points added to `score` when picked. */
  points?: number;
  /** table columns: what each cell holds. */
  kind?: TableColumnKind;
  /** table columns of kind `select`: the choices. */
  choices?: string[];
};

export const TABLE_COLUMN_KINDS = ["text", "number", "date", "select", "checkbox"] as const;
export type TableColumnKind = (typeof TABLE_COLUMN_KINDS)[number];

export const FIELD_WIDTHS = ["full", "three_quarters", "two_thirds", "half", "third", "quarter"] as const;
export type FieldWidth = (typeof FIELD_WIDTHS)[number];
export type ChoiceStyle = "list" | "buttons" | "cards" | "pills";

/** Where a field's starting value comes from. Locked prefills can't be changed by the person filling it in. */
export type Prefill = {
  /** `url`: ?<param>= on the link. `hca`: their Hack Club identity. `default`: fixed text. */
  source: "url" | "hca" | "default";
  /** URL param name, HCA key (see HCA_KEYS), or the default value. */
  value: string;
  locked?: boolean;
};

export const HCA_KEYS = [
  { key: "name", label: "Full name", scope: "name" },
  { key: "first_name", label: "First name", scope: "name" },
  { key: "last_name", label: "Last name", scope: "name" },
  { key: "email", label: "Email", scope: "email" },
  { key: "slack_id", label: "Slack ID", scope: "slack_id" },
  { key: "verification_status", label: "Verification status", scope: "verification_status" },
  { key: "ysws_eligible", label: "YSWS eligible (yes/no)", scope: "verification_status" },
  { key: "phone", label: "Phone number", scope: "basic_info" },
  { key: "birthday", label: "Birthday", scope: "birthdate" },
  { key: "address", label: "Primary address", scope: "address" },
  { key: "hca_id", label: "Hack Club ID", scope: "openid" },
] as const;
export type HcaKey = (typeof HCA_KEYS)[number]["key"];

/** Where a record or submission picker gets its choices. Never sent to the person filling it in. */
export type PickerSource =
  | { from: "form"; formId: string; labelField: string; detailField?: string; acceptedOnly?: boolean }
  | { from: "airtable"; connectionId: string; baseId: string; tableId: string; labelField: string; labelName: string; detailField?: string };

export type PaymentConfig = {
  /** Stripe connection (an integration id). */
  connectionId?: string;
  currency: string;
  /** A fixed amount in whole currency units, or the calculation to read it from. */
  amount?: number;
  variable?: string;
};

export type FormField = {
  /** Stable across edits and versions; answers are keyed by it. */
  id: string;
  type: FieldType;
  label: string;
  /** Markdown-lite help text under the label. */
  help?: string;
  /** Short name used for {{piping}}, URL prefill, webhooks and exports. Unique per form. */
  ref?: string;
  required?: boolean;
  placeholder?: string;
  hideLabel?: boolean;
  width?: FieldWidth;

  /** Choice-ish types, ranking, matrix rows, consent statements. */
  options?: FieldOption[];
  /** matrix, table: the columns. */
  columns?: FieldOption[];
  /** matrix: tick several columns per row. */
  multiPerRow?: boolean;
  /** url: takes several links, kept one per line. */
  multiple?: boolean;
  /** single_choice, multi_choice: an "Other" box. Stored as `other:<text>`. */
  allowOther?: boolean;
  randomize?: boolean;
  choiceStyle?: ChoiceStyle;
  /** Grid columns for choices (1–4). */
  choiceColumns?: number;
  /** dropdown: type to filter. */
  searchable?: boolean;

  /** Text: length. Number/slider: value. Multi choice/file: count. Scale/rating: range. */
  min?: number;
  max?: number;
  step?: number;
  minLabel?: string;
  maxLabel?: string;
  /** number: shown around the value, e.g. "$" or "kg". */
  prefix?: string;
  suffix?: string;
  /** rating: the icon. */
  icon?: "star" | "heart" | "thumb" | "number";
  /** short_text: a regular expression the whole answer must match. */
  pattern?: string;
  patternMessage?: string;
  /** date: earliest/latest allowed, YYYY-MM-DD. */
  minDate?: string;
  maxDate?: string;
  /** file: "image/*", ".pdf,.zip", "" for anything. */
  accept?: string;
  /** file: per-file limit in MB. */
  maxSizeMb?: number;
  /** address: ask for these parts. */
  addressParts?: { line2?: boolean; state?: boolean; postal?: boolean; country?: boolean };

  /** consent without options: a switch instead of a checkbox. */
  toggle?: boolean;

  /** image_block / video / pdf: the media URL. */
  src?: string;
  alt?: string;
  /** heading, statement: visual size. */
  size?: "sm" | "md" | "lg" | "xl";
  /** heading, statement, image: horizontal alignment. */
  align?: "left" | "center" | "right";
  /** banner: its color and icon. */
  tone?: "info" | "success" | "warning" | "error";
  /** html: markup shown in a sandboxed frame. */
  html?: string;
  /** html, pdf: frame height in px. */
  height?: number;

  /** social: which sites to ask for. */
  platforms?: string[];
  /** password: what it has to match. Checked on the server and never sent to the browser. */
  secret?: string;
  /** section: starts closed. */
  collapsed?: boolean;
  picker?: PickerSource;
  schedule?: ScheduleConfig;
  payment?: PaymentConfig;

  prefill?: Prefill;
  showIf?: Rule;

  /** Reviewers rate this answer with stars. Never sent to the person filling it in. */
  scored?: boolean;
  /** What reviewers should look for. Reviewer-only. */
  rubric?: string;
  /** How much this rating counts toward the overall score, 1 to 3. */
  weight?: number;
  /** Folded away in blind review because it could say who they are. */
  identifying?: boolean;
  /** Quiz: the correct option ids (single/multi) or text; adds `points` (default 1) to score when right. */
  correct?: string[];
};

/** Where Next goes. The first jump whose rule holds wins; otherwise the next visible page. */
export type Jump = Rule & { to: string };

export type FormPage = {
  id: string;
  /** review: lists the answers so far so they can be checked before submitting. Has no fields. */
  kind?: "form" | "review";
  title?: string;
  description?: string;
  fields: FormField[];
  showIf?: Rule;
  jumps?: Jump[];
  /** Label for this page's Next button. */
  nextLabel?: string;
  /** Image for split layouts, or a banner above the page in other layouts. */
  image?: string;
};

export type Ending = {
  id: string;
  title: string;
  /** Markdown-lite with {{piping}}. */
  body?: string;
  image?: string;
  /** Picked automatically when this holds (unless a jump chose another ending). */
  showIf?: Rule;
  /** Go here after submitting. {{piping}} works, values are URL-encoded. */
  redirectUrl?: string;
  /** Seconds to wait before redirecting; 0 goes straight there. */
  redirectDelay?: number;
  buttonLabel?: string;
  buttonUrl?: string;
  showScore?: boolean;
  /** Offer a PDF copy of the answers. */
  showPdf?: boolean;
};

export type Variable = {
  id: string;
  /** Used as {{v.name}} and in other formulas. */
  name: string;
  formula: string;
};

export type Welcome = {
  enabled: boolean;
  title?: string;
  body?: string;
  image?: string;
  buttonLabel?: string;
};

export type FormDefinition = {
  pages: FormPage[];
  endings?: Ending[];
  variables?: Variable[];
  welcome?: Welcome;
};

export type AnswerValue = string | number | boolean | string[] | Record<string, unknown> | null;
export type Answers = Record<string, AnswerValue>;

export type AddressValue = {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal?: string;
  country?: string;
};
/** matrix answer: row option id -> column id(s). */
export type MatrixValue = Record<string, string | string[]>;
/** file answer: uploaded file ids. */
export type FileRef = { id: string; name: string; size: number; mime: string };

/** date_range answer, both YYYY-MM-DD. */
export type DateRangeValue = { start: string; end: string };
/** location answer. */
export type LocationValue = { lat: number; lng: number };
/** table answer: one record per row, column id -> cell text ("yes" for a ticked checkbox). */
export type TableValue = { rows: Record<string, string>[] };

/** submission_picker, record_picker answer. */
export type PickValue = { items: { id: string; label: string }[] };
/** schedule answer. `timezone` is the one the person saw. */
export type ScheduleValue = Slot & { timezone: string };
/** payment answer: a Stripe payment, with the amount in the smallest unit. */
export type PaymentValue = { id: string; amount: number; currency: string };

export const OTHER_PREFIX = "other:";

// ---------- settings ----------

export const ACCESS_MODES = ["public", "signed_in"] as const;
export type AccessMode = (typeof ACCESS_MODES)[number];

export type Webhook = { id: string; url: string; secret?: string; events: WebhookEvent[]; enabled: boolean };
export const WEBHOOK_EVENTS = ["response.submitted", "response.updated", "response.decided", "response.withdrawn"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export type EmailConfirmation = {
  enabled: boolean;
  /** Email field to send to; empty uses their Hack Club email when signed in. */
  fieldId?: string;
  subject: string;
  body: string;
  includeAnswers: boolean;
};

export type Labels = {
  next: string;
  back: string;
  submit: string;
  start: string;
  other: string;
  required: string;
  choose: string;
};

export const DEFAULT_LABELS: Labels = {
  next: "Next",
  back: "Back",
  submit: "Submit",
  start: "Start",
  other: "Other",
  required: "Required",
  choose: "Choose…",
};

export type MessageKind = "received" | "accepted" | "needs_info" | "rejected";

export type Scoring = Record<string, { weight: 1 | 2 | 3; rubric?: string }>;
export type FormSettings = {
  /** public: anyone with the link. signed_in: Hack Club sign-in required. */
  access: AccessMode;
  /** Only people Hack Club has verified (ID checked). Requires sign-in. */
  verifiedOnly: boolean;
  /** Only people eligible for YSWS programs. Requires sign-in. */
  yswsOnly: boolean;
  /** Emails or Slack IDs allowed to fill it in. Empty means everyone (that passes the checks above). */
  allowlist: string[];
  /** Shared password, stored hashed. Empty for none. */
  passwordHash: string | null;

  /** One response per person (signed in) or per browser (public). */
  oneResponse: boolean;
  /** They can edit until someone starts reviewing it (reviewable) or until the form closes. */
  allowEdits: boolean;
  allowWithdraw: boolean;
  opensAt: string | null;
  closesAt: string | null;
  /** Stop accepting after this many submitted responses. */
  responseLimit: number | null;
  closedMessage: string;

  showProgress: boolean;
  allowBack: boolean;
  /** Keep in-progress answers on the server so they can pick up later on any device. */
  saveDrafts: boolean;
  captcha: boolean;

  /** Responses get decisions (accept, needs info, reject). Off: just collected. */
  reviewable: boolean;
  /** Staff may decide their own response (for testing). */
  allowSelfDecide: boolean;
  /** Blind review hides names and identifying answers. */
  blindReview: boolean;

  /** Answers reviewers rate, by question. Null: whatever the questions themselves say (`scored`). */
  scoring: Scoring | null;

  /** Slack DM to them when we get it (needs Slack set up and a sign-in). */
  notifyOnSubmit: boolean;
  /** Slack DM / email to them on a decision. */
  notifyOnDecision: boolean;
  messages: Partial<Record<MessageKind, string>>;
  /** Slack channel IDs to invite them to when accepted. */
  acceptSlackChannels: string[];

  /** Post new responses to a Slack channel (incoming webhook URL or channel ID with the bot). */
  slackWebhookUrl: string;
  slackChannelId: string;
  /** Email these addresses about every new response. */
  notifyEmails: string[];
  emailConfirmation: EmailConfirmation;
  webhooks: Webhook[];

  labels: Labels;
  seo: { title: string; description: string; image: string; noindex: boolean };
  /** Shown after submitting when no ending is defined. */
  confirmation: string;
};

export const DEFAULT_SETTINGS: FormSettings = {
  access: "public",
  verifiedOnly: false,
  yswsOnly: false,
  allowlist: [],
  passwordHash: null,
  oneResponse: false,
  allowEdits: false,
  allowWithdraw: false,
  opensAt: null,
  closesAt: null,
  responseLimit: null,
  closedMessage: "This form isn't taking responses right now.",
  showProgress: true,
  allowBack: true,
  saveDrafts: true,
  captcha: false,
  reviewable: false,
  allowSelfDecide: false,
  blindReview: true,
  scoring: null,
  notifyOnSubmit: false,
  notifyOnDecision: true,
  messages: {},
  acceptSlackChannels: [],
  slackWebhookUrl: "",
  slackChannelId: "",
  notifyEmails: [],
  emailConfirmation: {
    enabled: false,
    subject: "We got your response to {form}",
    body: "Hi {name},\n\nThanks for filling in {form}. Here's a copy of what you sent.",
    includeAnswers: true,
  },
  webhooks: [],
  labels: DEFAULT_LABELS,
  seo: { title: "", description: "", image: "", noindex: false },
  confirmation: "Thanks! Your response has been recorded.",
};

// ---------- responses ----------

export const RESPONSE_STATUSES = ["draft", "submitted", "in_review", "needs_info", "accepted", "rejected", "withdrawn"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];
export const DECISIONS = ["accepted", "needs_info", "rejected"] as const;
export type Decision = (typeof DECISIONS)[number];

export const STATUS_LABEL: Record<ResponseStatus, string> = {
  draft: "Partial",
  submitted: "New",
  in_review: "In review",
  needs_info: "Needs info",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

/** Who sent it, captured at submit time so later renames don't rewrite history. */
export type ResponseSnapshot = {
  name: string | null;
  email: string | null;
  slackId: string | null;
  hcaId: string | null;
  verificationStatus: string | null;
};

export type ResponseMeta = {
  userAgent?: string;
  referrer?: string;
  url?: Record<string, string>;
  startedAt?: string;
  /** Seconds from first answer to submit. */
  duration?: number;
  endingId?: string;
  variables?: Record<string, number | string>;
  embedded?: boolean;
  /** Airtable record made for this response, by integration id. */
  airtable?: Record<string, string>;
};

export const FORM_STATUSES = ["draft", "open", "closed", "archived"] as const;
export type FormStatus = (typeof FORM_STATUSES)[number];

export const MEMBER_ROLES = ["editor", "reviewer", "viewer"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
/** owner > editor > reviewer > viewer. */
export type FormRole = "owner" | MemberRole;
export const ROLE_RANK: Record<FormRole, number> = { viewer: 1, reviewer: 2, editor: 3, owner: 4 };

/** The person filling it in, as the form sees them. */
export type Respondent = {
  signedIn: boolean;
  hca: Partial<Record<HcaKey, string>> & { addressValue?: AddressValue };
};
