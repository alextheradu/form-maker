import type { H3Event } from "h3";
import { allFields } from "../../shared/forms/logic";
import type { FieldType } from "../../shared/forms/types";

/** Loads one field of a form for the person filling it in, after checking they may. */
export async function fieldRequest(event: H3Event, type: FieldType[], fieldId: string | undefined) {
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  const user = await getUser(event);
  const preview = getQuery(event).preview === "1" && atLeast(await formRole(user, form), "viewer");
  const view = viewOf(form, version, preview);
  if (!view) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  if (await gateFor(event, form, user, { preview, def: view.def })) throw createError({ statusCode: 403, statusMessage: "You can't fill this in right now" });
  const field = allFields(view.def).find((f) => f.id === fieldId && type.includes(f.type));
  if (!field) throw createError({ statusCode: 404, statusMessage: "Question not found" });
  return { form, view, field, user, preview };
}

/** Turns "this account was disconnected" and friends into an answer the form can show. */
export const unavailable = (e: unknown) => ((e as { statusCode?: number }).statusCode ? e : createError({ statusCode: 409, statusMessage: (e as Error).message }));
