// The dashboard list: forms you own or were added to (everything, for instance admins).
import { and, asc, count, desc, eq, inArray, notInArray, or } from "drizzle-orm";
import { folders, formMembers, forms, responses } from "../../db/schema";
import { windowState } from "../../../shared/forms/logic";
import type { FormRole } from "../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const admin = isAdmin(user);
  const memberRows = await db
    .select({ formId: formMembers.formId, role: formMembers.role })
    .from(formMembers)
    .where(or(eq(formMembers.userId, user.id), user.email ? eq(formMembers.email, user.email.toLowerCase()) : undefined));
  const memberOf = new Map<string, FormRole>();
  for (const m of memberRows) memberOf.set(m.formId, m.role);

  const rows = await db
    .select({
      id: forms.id,
      slug: forms.slug,
      title: forms.title,
      status: forms.status,
      settings: forms.settings,
      theme: forms.theme,
      dirty: forms.dirty,
      publishedVersionId: forms.publishedVersionId,
      ownerId: forms.ownerId,
      updatedAt: forms.updatedAt,
      createdAt: forms.createdAt,
      folderId: forms.folderId,
    })
    .from(forms)
    .where(admin ? undefined : or(eq(forms.ownerId, user.id), memberOf.size ? inArray(forms.id, [...memberOf.keys()]) : undefined))
    .orderBy(desc(forms.updatedAt))
    .limit(500);

  const ids = rows.map((r) => r.id);
  const counts = ids.length
    ? await db
        .select({ formId: responses.formId, status: responses.status, n: count() })
        .from(responses)
        .where(and(inArray(responses.formId, ids), notInArray(responses.status, ["draft"])))
        .groupBy(responses.formId, responses.status)
    : [];
  const total = new Map<string, number>();
  const fresh = new Map<string, number>();
  for (const c of counts) {
    if (c.status !== "withdrawn") total.set(c.formId, (total.get(c.formId) ?? 0) + c.n);
    if (c.status === "submitted") fresh.set(c.formId, c.n);
  }

  return {
    canCreate: canCreateForms(user),
    folders: await db.select({ id: folders.id, name: folders.name }).from(folders).where(eq(folders.ownerId, user.id)).orderBy(asc(folders.name)),
    forms: rows.map((r) => {
      const role: FormRole = r.ownerId === user.id || admin ? "owner" : (memberOf.get(r.id) ?? "viewer");
      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        status: r.status,
        state: windowState(r.status, r.settings, total.get(r.id) ?? 0),
        role,
        mine: r.ownerId === user.id,
        folderId: r.ownerId === user.id ? r.folderId : null,
        published: !!r.publishedVersionId,
        dirty: r.dirty,
        reviewable: r.settings.reviewable,
        responses: total.get(r.id) ?? 0,
        newResponses: fresh.get(r.id) ?? 0,
        updatedAt: r.updatedAt,
        createdAt: r.createdAt,
        swatch: {
          bg:
            r.theme.background.type === "gradient"
              ? r.theme.background.gradient.stops.map((s) => s.color)
              : r.theme.background.type === "animated"
                ? r.theme.background.animated.colors
                : [r.theme.background.color],
          primary: r.theme.colors.primary,
          // See-through (glass) cards show the background through them, like the real form.
          card: r.theme.shape.cardOpacity < 1 ? `color-mix(in srgb, ${r.theme.colors.card} ${Math.round(r.theme.shape.cardOpacity * 100)}%, transparent)` : r.theme.colors.card,
          text: r.theme.colors.text,
          font: r.theme.typography.headingFont,
          image: r.theme.background.type === "image" ? r.theme.background.image.url : "",
        },
      };
    }),
  };
});
