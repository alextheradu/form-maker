// Sends a response (or saves edits to one). Everything is re-checked here: who they are, whether
// the form is open, every answer, which questions were visible, locked prefills and uploads.

import { and, eq, inArray } from "drizzle-orm";
import { responseEvents, responses, type Response } from "../../../db/schema";
import { allFields, interpolate, maxQuizScore, pickEnding, prefillAnswers, validateAnswers, withoutPasswords } from "../../../../shared/forms/logic";
import { isUpload } from "../../../../shared/forms/fields";
import { renderMarkdown } from "../../../../shared/forms/markdown";
import type { Answers, ResponseMeta, ResponseSnapshot, ScheduleValue } from "../../../../shared/forms/types";

type Body = {
  answers?: Answers;
  url?: Record<string, unknown>;
  startedAt?: string;
  embedded?: boolean;
  captcha?: string;
  /** Saving edits to the response they already sent. */
  edit?: boolean;
  /** Honeypot: real people never fill this in. */
  website?: string;
};

export default defineEventHandler(async (event) => {
  rateLimit(event, "submit", 20, 60);
  const slug = getRouterParam(event, "slug") ?? "";
  const row = await formBySlug(slug);
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  const user = await getUser(event);
  const role = await formRole(user, form);
  const preview = getQuery(event).preview === "1" && atLeast(role, "viewer");
  const view = viewOf(form, version, preview);
  if (!view) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const def = view.def;

  const gate = await gateFor(event, form, user, { preview, def });
  if (gate) throw createError({ statusCode: 403, statusMessage: gate.message, data: { gate } });

  const body = (await readBody<Body>(event)) ?? {};
  if (body.website) return { ok: true, responseId: null, ending: null }; // bot; pretend it worked
  if (!preview && form.settings.captcha && env.turnstile.secret && !body.edit && !(await verifyTurnstile(event, body.captcha))) {
    throw createError({ statusCode: 400, statusMessage: "Please complete the check that you're human" });
  }

  const url: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.url ?? {}).slice(0, 50)) if (typeof v === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(k)) url[k] = v.slice(0, 1000);

  const respondent = respondentOf(user);
  const tokenHash = user ? null : tokenHashOf(event, form.id);
  const { sent, draft } = preview ? { sent: null, draft: null } : await mine(form.id, user, tokenHash);

  // Who is this response for, and is that allowed?
  let target: Response | null = null;
  if (body.edit) {
    if (!sent) throw createError({ statusCode: 409, statusMessage: "There's no response to edit" });
    if (!responseActions(sent, form, true).canEdit) throw createError({ statusCode: 409, statusMessage: "This response can't be edited anymore" });
    target = sent;
  } else if (!preview && sent && form.settings.oneResponse) {
    throw createError({ statusCode: 409, statusMessage: "You've already filled this in", data: { already: true } });
  } else if (!preview && sent && form.settings.reviewable && ["submitted", "in_review", "needs_info"].includes(sent.status)) {
    throw createError({ statusCode: 409, statusMessage: "Your last response is still being looked at", data: { already: true } });
  }
  if (!preview && !user && !tokenHash && (form.settings.oneResponse || form.settings.allowEdits)) {
    throw createError({ statusCode: 400, statusMessage: "Your browser didn't send its form token. Reload the page and try again." });
  }

  // Locked prefills (their Hack Club name, a hidden field…) always come from the server.
  const raw: Answers = { ...(body.answers && typeof body.answers === "object" ? body.answers : {}) };
  const { answers: prefilled, locked } = prefillAnswers(def, respondent, url);
  for (const id of locked) {
    if (prefilled[id] !== undefined) raw[id] = prefilled[id]!;
    else delete raw[id];
  }

  const fileCtx = preview ? undefined : await attachableFiles(form.id, user, tokenHash, target?.id ?? draft?.id ?? null, def);
  const { answers: checked, errors, walk } = validateAnswers(def, raw, respondent, url, { ...(fileCtx ? { files: fileCtx } : {}), skipPayments: preview });
  if (Object.keys(errors).length) throw invalid(errors);
  const live = await checkLive(form, walk, checked, target, preview);
  if (Object.keys(live.errors).length) throw invalid(live.errors);
  const answers = withoutPasswords(def, live.answers, true);

  const ending = pickEnding(def, walk);
  const bookings = walk.steps.flatMap((s) => s.fields).flatMap((f) => {
    const v = f.type === "schedule" ? (answers[f.id] as ScheduleValue | undefined) : undefined;
    return v ? [{ ...v, title: view.title, location: f.schedule?.location ?? null }] : [];
  });
  const endingOut = ending
    ? {
        id: ending.id,
        title: interpolate(ending.title, walk.env),
        html: renderMarkdown(interpolate(ending.body, walk.env)),
        image: ending.image ?? null,
        redirectUrl: ending.redirectUrl ? interpolate(ending.redirectUrl, walk.env, { encode: true }) : null,
        redirectDelay: ending.redirectDelay ?? 0,
        buttonLabel: ending.buttonLabel ?? null,
        buttonUrl: ending.buttonUrl ?? null,
        score: ending.showScore ? { score: walk.env.score, max: maxQuizScore(def) } : null,
        pdf: ending.showPdf === true && !preview,
        bookings,
      }
    : { id: null, title: "Thanks!", html: renderMarkdown(form.settings.confirmation), image: null, redirectUrl: null, redirectDelay: 0, buttonLabel: null, buttonUrl: null, score: null, pdf: false, bookings };

  if (preview) return { ok: true, preview: true, responseId: null, ending: endingOut };
  if (!view.versionId) throw createError({ statusCode: 404, statusMessage: "Form not found" });

  // Cap: re-check right before writing (the gate checked too, but races).
  if (!target && form.settings.responseLimit && (await submittedCount(form.id)) >= form.settings.responseLimit) {
    throw createError({ statusCode: 409, statusMessage: "This form just filled up. Thanks for your interest!" });
  }

  const fields = allFields(def);
  const firstText = (type: string) => {
    const f = fields.find((x) => x.type === type && typeof answers[x.id] === "string");
    return f ? (answers[f.id] as string) : null;
  };
  const nameField = fields.find((x) => (x.ref === "name" || x.ref === "full_name" || /^(full )?name$/i.test(x.label)) && typeof answers[x.id] === "string");
  const snapshot: ResponseSnapshot = {
    name: user?.name ?? (nameField ? (answers[nameField.id] as string) : null),
    email: user?.email ?? firstText("email"),
    slackId: user?.slackId ?? null,
    hcaId: user?.hcaId ?? null,
    verificationStatus: user?.verificationStatus ?? null,
  };
  const now = new Date();
  const startedAt = typeof body.startedAt === "string" && !Number.isNaN(Date.parse(body.startedAt)) ? body.startedAt : (draft?.meta.startedAt ?? undefined);
  const meta: ResponseMeta = {
    ...(target?.meta ?? draft?.meta ?? {}),
    userAgent: getHeader(event, "user-agent")?.slice(0, 300),
    referrer: getHeader(event, "referer")?.slice(0, 500),
    url,
    ...(startedAt ? { startedAt, duration: Math.max(0, Math.round((now.getTime() - Date.parse(startedAt)) / 1000)) } : {}),
    ...(ending?.id ? { endingId: ending.id } : {}),
    variables: Object.fromEntries(Object.entries(walk.env.variables).filter(([, v]) => typeof v === "number" || typeof v === "string")) as Record<string, number | string>,
    embedded: body.embedded === true,
  };

  const firstSubmit = !target;
  const versionId = view.versionId;
  const saved: Response = await db.transaction(async (tx) => {
    await live.reserve(tx);
    const row = await write(tx);
    await live.charge().catch((e: Error) => {
      throw createError({ statusCode: 402, statusMessage: `Your card couldn't be charged: ${e.message}` });
    });
    return row;
  });

  async function write(tx: Parameters<typeof live.reserve>[0]): Promise<Response> {
    if (target) {
      const from = target.status;
      const [u] = await tx
        .update(responses)
        .set({ answers, meta, score: walk.env.score, status: "submitted", snapshot: { ...snapshot, ...(target.snapshot ?? {}) }, versionId })
        .where(and(eq(responses.id, target.id), inArray(responses.status, ["submitted", "needs_info"])))
        .returning();
      if (!u) throw createError({ statusCode: 409, statusMessage: "Someone started reviewing it just now, so it can't be edited." });
      await tx.insert(responseEvents).values({ responseId: u.id, actorId: user?.id ?? null, kind: "edit", meta: { from, by: "respondent" } });
      return u;
    }
    if (draft) {
      const [u] = await tx
        .update(responses)
        .set({ answers, meta, score: walk.env.score, status: "submitted", snapshot, submittedAt: now, versionId })
        .where(and(eq(responses.id, draft.id), eq(responses.status, "draft")))
        .returning();
      if (!u) throw createError({ statusCode: 409, statusMessage: "That was already sent. Reload to see it." });
      return u;
    }
    const [c] = await tx
      .insert(responses)
      .values({ formId: form.id, versionId, userId: user?.id ?? null, tokenHash, status: "submitted", answers, snapshot, meta, score: walk.env.score, submittedAt: now })
      .returning();
    return c!;
  }

  const fileIds = fields.filter((f) => isUpload(f.type)).flatMap((f) => (Array.isArray(answers[f.id]) ? (answers[f.id] as string[]) : []));
  await attachFiles(fileIds, saved.id);
  if (firstSubmit) {
    const visitor = getHeader(event, "x-fw-visitor");
    if (visitor && /^[A-Za-z0-9_-]{8,64}$/.test(visitor)) await trackEvent(form.id, visitor, "submit");
  }

  const files = await filesFor(saved.id);
  event.waitUntil(onSubmitted(form, version!, saved, user, files, firstSubmit).catch((e) => console.error("[submit] notifications failed", e)));

  return {
    ok: true,
    responseId: saved.id,
    ending: endingOut,
    sent: sentSummary(saved, form, true),
  };
});
