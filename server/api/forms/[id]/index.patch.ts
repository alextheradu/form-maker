// Autosave from the builder. Questions and design go to the draft (respondents keep the published
// version until Publish); settings apply straight away.
import { eq } from "drizzle-orm";
import { forms } from "../../../db/schema";
import { definitionProblems, RESERVED_SLUGS, sanitizeDefinition, sanitizeSettings, SLUG } from "../../../../shared/forms/logic";
import { sanitizeTheme } from "../../../../shared/theme/schema";

type Body = { title?: string; description?: string | null; definition?: unknown; theme?: unknown; settings?: unknown; slug?: string; folderId?: string | null };

export default defineEventHandler(async (event) => {
  const body = (await readBody<Body>(event)) ?? {};
  const { form, user } = await requireForm(event, "editor");
  const patch: Partial<typeof forms.$inferInsert> = {};
  let draftChanged = false;

  if (typeof body.title === "string") {
    patch.title = body.title.trim().slice(0, 200) || "Untitled form";
    draftChanged ||= patch.title !== form.title;
  }
  if (body.description !== undefined) {
    patch.description = typeof body.description === "string" ? body.description.slice(0, 5000) || null : null;
    draftChanged ||= patch.description !== form.description;
  }
  if (body.definition !== undefined) {
    patch.definition = sanitizeDefinition(body.definition);
    await assertPickerAccess(user.id, patch.definition, form.definition);
    draftChanged = true;
  }
  if (body.theme !== undefined) {
    patch.theme = sanitizeTheme(body.theme);
    draftChanged = true;
  }
  if (body.settings !== undefined) patch.settings = sanitizeSettings(body.settings, form.settings);
  if (typeof body.slug === "string" && body.slug !== form.slug) {
    const slug = body.slug.trim().toLowerCase();
    if (!SLUG.test(slug) || RESERVED_SLUGS.has(slug)) throw createError({ statusCode: 400, statusMessage: "Links can use lowercase letters, numbers and dashes" });
    if ((await uniqueSlug(slug, form.id)) !== slug) throw createError({ statusCode: 409, statusMessage: "That link is taken" });
    patch.slug = slug;
  }
  if (body.folderId !== undefined && form.ownerId === user.id) {
    if (body.folderId !== null && !(await ownFolder(user.id, body.folderId))) throw createError({ statusCode: 404, statusMessage: "Folder not found" });
    patch.folderId = body.folderId;
  }
  if (draftChanged && form.publishedVersionId) patch.dirty = true;
  if (!Object.keys(patch).length) return { ok: true, form: editorView(form) };

  const [updated] = await db.update(forms).set(patch).where(eq(forms.id, form.id)).returning();
  if (patch.settings && JSON.stringify(patch.settings.scoring) !== JSON.stringify(form.settings.scoring ?? null)) await rescore(updated!);
  return { ok: true, form: editorView(updated!), problems: definitionProblems(updated!.definition) };
});
