// The respondent side: loading a form by slug, who may fill it in, and finding their response.

import type { H3Event } from "h3";
import { createHash, createHmac } from "node:crypto";
import { and, count, desc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { files, formEvents, forms, formVersions, responses, type FileRow, type Form, type FormVersion, type Response, type User } from "../db/schema";
import { allFields, windowState } from "../../shared/forms/logic";
import { isUpload } from "../../shared/forms/fields";
import { publicDefinition } from "../../shared/forms/scoring";
import { HCA_KEYS, STATUS_LABEL, type FileRef, type FormDefinition, type FormSettings } from "../../shared/forms/types";
import type { Theme } from "../../shared/theme/schema";

export async function formBySlug(slug: string) {
  if (!/^[a-z0-9-]{1,64}$/.test(slug)) return null;
  const [row] = await db
    .select({ form: forms, version: formVersions })
    .from(forms)
    .leftJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
    .where(eq(forms.slug, slug))
    .limit(1);
  return row ?? null;
}

/** Responses that count toward the cap and "one response" (sent and not withdrawn). */
export async function submittedCount(formId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(responses)
    .where(and(eq(responses.formId, formId), notInArray(responses.status, ["draft", "withdrawn"])));
  return row?.n ?? 0;
}

/** Only what the person filling it in needs to know about the settings. */
export function publicSettings(s: FormSettings) {
  return {
    access: s.access,
    oneResponse: s.oneResponse,
    allowEdits: s.allowEdits,
    allowWithdraw: s.allowWithdraw,
    showProgress: s.showProgress,
    allowBack: s.allowBack,
    saveDrafts: s.saveDrafts,
    captcha: s.captcha && !!env.turnstile.siteKey && !!env.turnstile.secret,
    reviewable: s.reviewable,
    labels: s.labels,
    seo: s.seo,
    confirmation: s.confirmation,
    closedMessage: s.closedMessage,
    closesAt: s.closesAt,
    opensAt: s.opensAt,
  };
}
export type PublicSettings = ReturnType<typeof publicSettings>;

export type Gate =
  | { reason: "signin"; message: string; scopes: string[] }
  | { reason: "verified" | "ysws" | "allowlist" | "password"; message: string }
  | { reason: "closed" | "upcoming" | "full" | "draft" | "archived"; message: string };

/** HCA scopes this form's prefills need. */
export function scopesNeeded(def: FormDefinition): string[] {
  const out = new Set<string>();
  for (const f of allFields(def)) {
    if (f.prefill?.source !== "hca") continue;
    const scope = HCA_KEYS.find((k) => k.key === f.prefill!.value)?.scope;
    if (scope && ["address", "birthdate", "basic_info"].includes(scope)) out.add(scope);
  }
  return [...out];
}

const pwCookie = (formId: string) => `fw_pw_${formId.slice(0, 8)}`;
const pwProof = (form: Pick<Form, "id" | "settings">) => createHmac("sha256", process.env.NUXT_APP_SECRET ?? process.env.NUXT_SESSION_PASSWORD ?? "formwork-dev-secret").update(`${form.id}:${form.settings.passwordHash}`).digest("hex").slice(0, 32);

export function unlockForm(event: H3Event, form: Pick<Form, "id" | "settings">) {
  setCookie(event, pwCookie(form.id), pwProof(form), { httpOnly: true, secure: env.baseUrl.startsWith("https://"), sameSite: "lax", maxAge: 60 * 60 * 24 * 30, path: "/" });
}

/** Why this person can't fill it in right now, or null if they can. */
export async function gateFor(event: H3Event, form: Form, user: User | null, opts: { preview?: boolean; def?: FormDefinition } = {}): Promise<Gate | null> {
  const s = form.settings;
  if (!opts.preview) {
    const state = windowState(form.status, s, s.responseLimit ? await submittedCount(form.id) : 0);
    if (state === "draft") return { reason: "draft", message: "This form hasn't been published yet." };
    if (state === "archived") return { reason: "archived", message: "This form has been archived." };
    if (state === "upcoming") return { reason: "upcoming", message: `This form opens ${new Date(s.opensAt!).toUTCString()}.` };
    if (state === "closed") return { reason: "closed", message: s.closedMessage };
    if (state === "full") return { reason: "full", message: "This form has all the responses it needs. Thanks for your interest!" };
  }
  const needsSignIn = s.access === "signed_in" || s.verifiedOnly || s.yswsOnly || s.allowlist.length > 0;
  if (needsSignIn && !user) return { reason: "signin", message: "Sign in with your Hack Club account to fill this in.", scopes: opts.def ? scopesNeeded(opts.def) : [] };
  if (user && !opts.preview) {
    if (s.verifiedOnly && user.verificationStatus !== "verified")
      return { reason: "verified", message: "This form is only open to people Hack Club has verified. You can get verified at auth.hackclub.com." };
    if (s.yswsOnly && user.yswsEligible !== true) return { reason: "ysws", message: "This form is only open to people eligible for You Ship, We Ship programs." };
    if (s.allowlist.length) {
      const ids = [user.email?.toLowerCase(), user.slackId?.toLowerCase()].filter(Boolean) as string[];
      if (!ids.some((x) => s.allowlist.includes(x))) return { reason: "allowlist", message: "This form is invite-only, and your account isn't on the list." };
    }
  }
  if (s.passwordHash && !opts.preview && getCookie(event, pwCookie(form.id)) !== pwProof(form)) return { reason: "password", message: "This form is password protected." };
  return null;
}

/** Anonymous respondents identify themselves with a random token kept in their browser. */
export function tokenHashOf(event: H3Event, formId: string): string | null {
  const token = getHeader(event, "x-fw-token");
  if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return createHash("sha256").update(`${formId}:${token}`).digest("hex");
}

/** Whose responses are these: the signed-in user, or (for public forms) the browser token. */
export function ownerFilter(formId: string, user: User | null, tokenHash: string | null) {
  if (user) return and(eq(responses.formId, formId), eq(responses.userId, user.id));
  if (tokenHash) return and(eq(responses.formId, formId), isNull(responses.userId), eq(responses.tokenHash, tokenHash));
  return null;
}

/** Their newest sent response and their in-progress draft, if any. */
export async function mine(formId: string, user: User | null, tokenHash: string | null) {
  const where = ownerFilter(formId, user, tokenHash);
  if (!where) return { sent: null, draft: null };
  const rows = await db.select().from(responses).where(where).orderBy(desc(responses.createdAt)).limit(20);
  return { sent: rows.find((r) => r.status !== "draft") ?? null, draft: rows.find((r) => r.status === "draft") ?? null };
}

/** What they can do with a response they already sent. */
export function responseActions(r: Response, form: Form, open: boolean) {
  const s = form.settings;
  const editable = open && (r.status === "needs_info" || (r.status === "submitted" && s.allowEdits));
  return {
    canEdit: editable,
    canWithdraw: s.allowWithdraw && ["submitted", "needs_info"].includes(r.status),
    canSendAnother: open && !s.oneResponse && (!s.reviewable || ["accepted", "rejected", "withdrawn"].includes(r.status)),
  };
}

export function sentSummary(r: Response, form: Form, open: boolean) {
  return {
    id: r.id,
    status: r.status,
    statusLabel: form.settings.reviewable ? STATUS_LABEL[r.status] : "Sent",
    answers: r.answers,
    submittedAt: r.submittedAt,
    decisionNote: ["accepted", "rejected", "needs_info"].includes(r.status) ? r.decisionNote : null,
    ...responseActions(r, form, open),
  };
}

/** The version people see: the published one, or the draft for the form's team in preview. */
export function viewOf(form: Form, version: FormVersion | null, preview: boolean): { def: FormDefinition; theme: Theme; title: string; description: string | null; versionId: string | null } | null {
  if (preview) return { def: form.definition, theme: form.theme, title: form.title, description: form.description, versionId: version?.id ?? null };
  if (!version) return null;
  return { def: version.definition, theme: version.theme, title: version.title, description: version.description, versionId: version.id };
}

export const clientDefinition = (def: FormDefinition) => publicDefinition(def);

/** Uploads this person may attach to a response: theirs, for this form, not yet attached elsewhere. */
export async function attachableFiles(formId: string, user: User | null, tokenHash: string | null, responseId: string | null, def: FormDefinition): Promise<Map<string, FileRef>> {
  const wanted = new Set<string>();
  for (const f of allFields(def)) if (isUpload(f.type)) wanted.add(f.id);
  if (!wanted.size) return new Map();
  const who = user ? eq(files.uploaderId, user.id) : tokenHash ? eq(files.tokenHash, tokenHash) : null;
  if (!who) return new Map();
  const rows: Pick<FileRow, "id" | "name" | "size" | "mime">[] = await db
    .select({ id: files.id, name: files.name, size: files.size, mime: files.mime })
    .from(files)
    .where(and(eq(files.formId, formId), eq(files.kind, "answer"), who, responseId ? or(isNull(files.responseId), eq(files.responseId, responseId)) : isNull(files.responseId)));
  return new Map(rows.map((r) => [r.id, r]));
}

export async function attachFiles(ids: string[], responseId: string) {
  if (!ids.length) return;
  await db.update(files).set({ responseId }).where(inArray(files.id, ids));
}

export async function trackEvent(formId: string, visitorId: string, kind: "view" | "start" | "page" | "submit", pageId: string | null = null) {
  await db
    .insert(formEvents)
    .values({ formId, visitorId: visitorId.slice(0, 64), kind, pageId: pageId?.slice(0, 40) ?? null })
    .catch(() => {});
}

export async function verifyTurnstile(event: H3Event, token: unknown) {
  if (!env.turnstile.secret) return true;
  if (typeof token !== "string" || !token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.turnstile.secret, response: token, remoteip: clientIp(event) }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { success?: boolean } | null;
  return json?.success === true;
}

