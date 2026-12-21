// Writes a whole form from a description, then creates it.
import { NEEDS_SETUP, newField, newId, opt, refFromLabel, takesOptions } from "../../../shared/forms/fields";
import { DEFAULT_SETTINGS, FIELD_TYPES, HCA_KEYS, type FormDefinition, type FormField } from "../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  if (!canCreateForms(user)) throw createError({ statusCode: 403, statusMessage: "You can't create forms on this instance" });
  rateLimit(event, "ai", 12, 600);
  const { prompt, theme } = (await readBody<{ prompt?: string; theme?: unknown }>(event)) ?? {};
  if (!prompt?.trim()) throw createError({ statusCode: 400, statusMessage: "Describe the form you want" });
  let out;
  try {
    out = await writeForm(prompt);
  } catch (e: unknown) {
    const err = e as { statusCode?: number; message?: string };
    if (err.statusCode) throw e;
    console.error("[ai] form failed:", err.message);
    throw createError({ statusCode: 502, statusMessage: `The AI hit a problem: ${(err.message ?? "unknown").slice(0, 200)}` });
  }

  const definition: FormDefinition = {
    pages: (out.pages ?? []).slice(0, 20).map((p) => ({
      id: newId("p_"),
      ...(p.title ? { title: p.title } : {}),
      fields: (p.fields ?? []).slice(0, 60).flatMap((f): FormField[] => {
        if (!(FIELD_TYPES as readonly string[]).includes(f.type) || NEEDS_SETUP.has(f.type)) return [];
        const field: FormField = { ...newField(f.type), label: f.label || "Untitled question" };
        if (f.help) field.help = f.help;
        if (f.ref) field.ref = refFromLabel(f.ref);
        if (f.required) field.required = true;
        if (f.placeholder) field.placeholder = f.placeholder;
        if (f.width && f.width !== "full") field.width = f.width;
        if (f.options?.length && takesOptions(f.type)) field.options = f.options.slice(0, 50).map(opt);
        if ((f.type === "matrix" || f.type === "table") && f.columns?.length) field.columns = f.columns.slice(0, 12).map(opt);
        if (typeof f.min === "number") field.min = f.min;
        if (typeof f.max === "number") field.max = f.max;
        if (f.hcaPrefill && f.hcaPrefill !== "none" && HCA_KEYS.some((k) => k.key === f.hcaPrefill)) field.prefill = { source: "hca", value: f.hcaPrefill };
        return [field];
      }),
    })),
    endings: [{ id: newId("e_"), title: out.endingTitle || "Thanks!", ...(out.endingBody ? { body: out.endingBody } : {}) }],
  };
  if (!definition.pages.length) definition.pages.push({ id: newId("p_"), fields: [] });
  const form = await createForm(user, {
    title: out.title || "Untitled form",
    description: out.description,
    definition,
    theme,
    settings: { ...DEFAULT_SETTINGS, access: out.signIn ? "signed_in" : "public", reviewable: !!out.reviewable, oneResponse: !!out.reviewable, allowEdits: !!out.reviewable },
  });
  return { id: form.id, slug: form.slug };
});
