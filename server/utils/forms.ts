import { count, desc, eq, max } from "drizzle-orm";
import { forms, formVersions, responses, type Form, type User } from "../db/schema";
import { allFields, definitionProblems, RESERVED_SLUGS, sanitizeDefinition, slugify, SLUG } from "../../shared/forms/logic";
import type { IntegrationType } from "../../shared/integrations";
import { DEFAULT_SETTINGS, type FormField, type FormSettings } from "../../shared/forms/types";
import { DEFAULT_THEME, sanitizeTheme } from "../../shared/theme/schema";

/** A free slug based on `want`, adding -2, -3… as needed. */
export async function uniqueSlug(want: string, exceptFormId?: string) {
  let base = slugify(want);
  if (!SLUG.test(base) || RESERVED_SLUGS.has(base)) base = `form-${base}`.slice(0, 48);
  for (let i = 1; i < 200; i++) {
    const candidate = i === 1 ? base : `${base.slice(0, 44)}-${i}`;
    const [hit] = await db.select({ id: forms.id }).from(forms).where(eq(forms.slug, candidate)).limit(1);
    if (!hit || hit.id === exceptFormId) return candidate;
  }
  return `${base.slice(0, 30)}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function createForm(user: User, seed: { title: string; description?: string; definition: unknown; theme?: unknown; settings?: Partial<FormSettings> }) {
  const definition = sanitizeDefinition(seed.definition);
  await assertPickerAccess(user.id, definition);
  const theme = sanitizeTheme(seed.theme ?? DEFAULT_THEME);
  const settings: FormSettings = { ...DEFAULT_SETTINGS, ...(seed.settings ?? {}), passwordHash: null };
  const title = seed.title.trim().slice(0, 200) || "Untitled form";
  const [form] = await db
    .insert(forms)
    .values({ slug: await uniqueSlug(title), title, description: seed.description?.slice(0, 5000) || null, definition, theme, settings, ownerId: user.id, dirty: true })
    .returning();
  return form!;
}

/** Fields that use an account which has since been disconnected (or was never copied to a duplicate). */
async function connectionProblems(form: Form): Promise<string[]> {
  type Use = { f: FormField; type: IntegrationType; id: string; name: string };
  const uses = allFields(form.definition).flatMap((f): Use[] => {
    if (f.picker?.from === "airtable") return [{ f, type: "airtable", id: f.picker.connectionId, name: "Airtable account" }];
    if (f.payment?.connectionId) return [{ f, type: "stripe", id: f.payment.connectionId, name: "Stripe account" }];
    if (f.schedule?.calendarId) return [{ f, type: "calendar", id: f.schedule.calendarId, name: "calendar" }];
    return [];
  });
  const found = await Promise.all(uses.map(async (u) => ((await connection(form.id, u.type, u.id)) ? [] : [`"${u.f.label}" uses a ${u.name} that isn't connected`])));
  return found.flat();
}

/** Freezes the draft into a new version and points the form at it. Opens a draft form. */
export async function publishForm(form: Form, user: User) {
  const problems = [...definitionProblems(form.definition), ...(await connectionProblems(form))];
  if (problems.length) throw createError({ statusCode: 422, statusMessage: "Fix these before publishing", data: { problems } });
  const [{ v } = { v: 0 }] = await db.select({ v: max(formVersions.version) }).from(formVersions).where(eq(formVersions.formId, form.id));
  const [version] = await db
    .insert(formVersions)
    .values({ formId: form.id, version: (v ?? 0) + 1, title: form.title, description: form.description, definition: form.definition, theme: form.theme, publishedBy: user.id })
    .returning();
  const [updated] = await db
    .update(forms)
    .set({ publishedVersionId: version!.id, dirty: false, status: form.status === "draft" ? "open" : form.status })
    .where(eq(forms.id, form.id))
    .returning();
  return { form: updated!, version: version! };
}

export function editorView(form: Form) {
  const { passwordHash, ...settings } = form.settings;
  return {
    id: form.id,
    slug: form.slug,
    title: form.title,
    description: form.description,
    status: form.status,
    definition: form.definition,
    theme: form.theme,
    settings: { ...settings, passwordHash: null },
    hasPassword: !!passwordHash,
    dirty: form.dirty,
    published: !!form.publishedVersionId,
    publishedVersionId: form.publishedVersionId,
    ownerId: form.ownerId,
    createdAt: form.createdAt,
    updatedAt: form.updatedAt,
    problems: definitionProblems(form.definition),
  };
}

export async function responseCounts(formId: string) {
  const rows = await db.select({ status: responses.status, n: count() }).from(responses).where(eq(responses.formId, formId)).groupBy(responses.status);
  const out: Record<string, number> = {};
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function latestVersions(formId: string) {
  return db
    .select({ id: formVersions.id, version: formVersions.version, title: formVersions.title, publishedAt: formVersions.publishedAt, publishedBy: formVersions.publishedBy })
    .from(formVersions)
    .where(eq(formVersions.formId, formId))
    .orderBy(desc(formVersions.version));
}

