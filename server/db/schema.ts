import { sql } from "drizzle-orm";
import { bigserial, boolean, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { AddressValue, Answers, FormDefinition, FormSettings, MemberRole, ResponseMeta, ResponseSnapshot } from "../../shared/forms/types";
import type { IntegrationConfig, IntegrationType } from "../../shared/integrations";
import type { Theme } from "../../shared/theme/schema";

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** What Hack Club told us about someone, refreshed on every sign-in. */
export type Identity = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  birthday?: string;
  address?: AddressValue;
  addresses?: (AddressValue & { id: string; primary: boolean })[];
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  hcaId: text("hca_id").notNull().unique(),
  email: text("email"),
  name: text("name"),
  slackId: text("slack_id"),
  verificationStatus: text("verification_status"),
  yswsEligible: boolean("ysws_eligible"),
  identity: jsonb("identity").$type<Identity>().notNull().default({}),
  /** Scopes Hack Club granted us last time, so forms can ask for more when they need it. */
  scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
  /** Their own AI key, sealed. Null until they've been asked for one, empty if they said no. */
  aiKey: text("ai_key"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  ...timestamps,
});

export const formStatus = pgEnum("form_status", ["draft", "open", "closed", "archived"]);
export const responseStatus = pgEnum("response_status", ["draft", "submitted", "in_review", "needs_info", "accepted", "rejected", "withdrawn"]);

/** Personal folders on the dashboard. */
export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    ...timestamps,
  },
  (t) => [index("folders_owner_idx").on(t.ownerId)],
);

export const forms = pgTable(
  "forms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    status: formStatus("status").notNull().default("draft"),
    /** The draft. Respondents see the published version until Publish. */
    definition: jsonb("definition").$type<FormDefinition>().notNull(),
    theme: jsonb("theme").$type<Theme>().notNull(),
    /** Settings apply straight away (no publish step). */
    settings: jsonb("settings").$type<FormSettings>().notNull(),
    publishedVersionId: uuid("published_version_id").references((): AnyPgColumn => formVersions.id, { onDelete: "set null" }),
    /** Draft differs from the published version. */
    dirty: boolean("dirty").notNull().default(false),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
    /** The owner's folder. */
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("forms_owner_idx").on(t.ownerId)],
);

/** Immutable snapshot of what respondents see. Editing a live form publishes a new one; old answers keep theirs. */
export const formVersions = pgTable(
  "form_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references((): AnyPgColumn => forms.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    definition: jsonb("definition").$type<FormDefinition>().notNull(),
    theme: jsonb("theme").$type<Theme>().notNull(),
    publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("form_versions_form_version_idx").on(t.formId, t.version)],
);

/** Collaborators. Matched by user id once they've signed in, or by email before that. */
export const formMembers = pgTable(
  "form_members",
  {
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<MemberRole>().notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.formId, t.email] }), index("form_members_user_idx").on(t.userId), index("form_members_email_idx").on(t.email)],
);

export const responses = pgTable(
  "responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    versionId: uuid("version_id")
      .notNull()
      .references(() => formVersions.id, { onDelete: "restrict" }),
    /** Signed-in respondent. Null for anonymous responses to public forms. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** SHA-256 of the browser token that owns an anonymous response (to resume drafts and edit). */
    tokenHash: text("token_hash"),
    status: responseStatus("status").notNull().default("draft"),
    answers: jsonb("answers").$type<Answers>().notNull().default({}),
    snapshot: jsonb("snapshot").$type<ResponseSnapshot>(),
    meta: jsonb("meta").$type<ResponseMeta>().notNull().default({}),
    /** Quiz score at submit time. */
    score: real("score"),
    /** Average of reviewers' overall scores. */
    reviewScore: real("review_score"),
    starred: boolean("starred").notNull().default(false),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    decisionNote: text("decision_note"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("responses_form_status_idx").on(t.formId, t.status, t.submittedAt),
    index("responses_user_idx").on(t.userId),
    index("responses_token_idx").on(t.formId, t.tokenHash),
  ],
);

/** Comments, scores, status changes, edits and notifications on a response, oldest first. */
export const responseEvents = pgTable(
  "response_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    responseId: uuid("response_id")
      .notNull()
      .references(() => responses.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** comment | score | status | edit | notify */
    kind: text("kind").notNull(),
    body: text("body"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("response_events_response_idx").on(t.responseId, t.createdAt)],
);

/** Funnel analytics: a view, the first answer, each page reached, a submit. One row per event. */
export const formEvents = pgTable(
  "form_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    /** Random per browser visit; never tied to a person. */
    visitorId: text("visitor_id").notNull(),
    kind: text("kind").$type<"view" | "start" | "page" | "submit">().notNull(),
    pageId: text("page_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("form_events_form_idx").on(t.formId, t.kind, t.createdAt)],
);

/** Uploads: answers to file/signature fields, and images/fonts used by themes. */
export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null for theme assets that aren't tied to one form. */
    formId: uuid("form_id").references(() => forms.id, { onDelete: "cascade" }),
    responseId: uuid("response_id").references(() => responses.id, { onDelete: "set null" }),
    /** answer: private to the form's team and the uploader. asset: public (theme images, fonts). */
    kind: text("kind").$type<"answer" | "asset">().notNull(),
    uploaderId: uuid("uploader_id").references(() => users.id, { onDelete: "set null" }),
    tokenHash: text("token_hash"),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    /** Stored here unless S3 is configured, in which case `storageKey` points at the object. */
    data: bytea("data"),
    storageKey: text("storage_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("files_form_idx").on(t.formId), index("files_response_idx").on(t.responseId)],
);

/** Saved themes: a personal library, including ones the AI designed. */
export const themes = pgTable("themes", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  theme: jsonb("theme").$type<Theme>().notNull(),
  /** How it was made, e.g. { ai: true, from: "github:hackclub/disposition" }. */
  source: jsonb("source").$type<Record<string, unknown>>().notNull().default({}),
  ...timestamps,
});

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    responseId: uuid("response_id").references(() => responses.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    event: text("event").notNull(),
    status: integer("status"),
    ok: boolean("ok").notNull(),
    error: text("error"),
    durationMs: integer("duration_ms"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("webhook_deliveries_form_idx").on(t.formId, t.createdAt)],
);

/** Places a form sends its responses: an Airtable table, a Discord channel. */
export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    formId: uuid("form_id")
      .notNull()
      .references(() => forms.id, { onDelete: "cascade" }),
    type: text("type").$type<IntegrationType>().notNull(),
    config: jsonb("config").$type<IntegrationConfig>().notNull(),
    /** API token or webhook URL, encrypted (server/utils/seal.ts). Never sent to the browser. */
    secret: text("secret").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastError: text("last_error"),
    ...timestamps,
  },
  (t) => [index("integrations_form_idx").on(t.formId)],
);

// ---------- AI apps connected over MCP (server/utils/oauth.ts) ----------

/** Apps that registered themselves. Ones that host their own metadata document aren't stored. */
export const oauthClients = pgTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: jsonb("redirect_uris").$type<string[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
/** Handed to an app once someone approves it, and swapped for tokens within minutes. */
export const oauthCodes = pgTable("oauth_codes", {
  hash: text("hash").primaryKey(),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
/** An app someone connected. Deleting it disconnects the app at once. */
export const oauthGrants = pgTable(
  "oauth_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    clientName: text("client_name").notNull(),
    refreshHash: text("refresh_hash").notNull(),
    previousHash: text("previous_hash"),
    refreshedAt: timestamp("refreshed_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("oauth_grants_user_idx").on(t.userId), index("oauth_grants_refresh_idx").on(t.refreshHash)],
);

export type OauthGrant = typeof oauthGrants.$inferSelect;
export type Integration = typeof integrations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Form = typeof forms.$inferSelect;
export type FormVersion = typeof formVersions.$inferSelect;
export type Response = typeof responses.$inferSelect;
export type ResponseEvent = typeof responseEvents.$inferSelect;
export type FileRow = typeof files.$inferSelect;
