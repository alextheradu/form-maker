// Everything the form page needs in one request.
import { prefillAnswers } from "../../../../shared/forms/logic";
import { HCA_KEYS } from "../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug") ?? "";
  const row = await formBySlug(slug);
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  const user = await getUser(event);
  const role = await formRole(user, form);
  const preview = getQuery(event).preview === "1" && atLeast(role, "viewer");
  const view = viewOf(form, version, preview);
  if (!view) throw createError({ statusCode: 404, statusMessage: "Form not found" });

  const gate = await gateFor(event, form, user, { preview, def: view.def });
  const respondent = respondentOf(user);
  const tokenHash = tokenHashOf(event, form.id);
  const { sent, draft } = gate || preview ? { sent: null, draft: null } : await mine(form.id, user, tokenHash);
  const needed = scopesNeeded(view.def);
  const granted = new Set(user?.scopes ?? []);

  // HCA prefill values only for keys this form actually uses: no reason to ship the rest.
  const usedHca = new Set<string>();
  for (const p of view.def.pages) for (const f of p.fields) if (f.prefill?.source === "hca") usedHca.add(f.prefill.value);
  for (const p of view.def.pages) for (const f of p.fields) for (const c of f.showIf?.conditions ?? []) if (c.source.startsWith("hca:")) usedHca.add(c.source.slice(4));
  const hca: Record<string, unknown> = {};
  for (const k of usedHca) if (k in respondent.hca) hca[k] = respondent.hca[k as keyof typeof respondent.hca];
  if (usedHca.has("address") && respondent.hca.addressValue) hca.addressValue = respondent.hca.addressValue;
  // Piping can use first_name/name anywhere ({{hca.first_name}}), so always include the basics.
  for (const k of ["name", "first_name", "last_name"] as const) if (respondent.hca[k]) hca[k] = respondent.hca[k];

  return {
    form: {
      id: form.id,
      slug: form.slug,
      title: view.title,
      description: view.description,
      definition: clientDefinition(view.def),
      theme: view.theme,
      settings: publicSettings(form.settings),
      versionId: view.versionId,
    },
    preview,
    canManage: !!role,
    gate,
    user: user ? { name: user.name, email: user.email } : null,
    respondent: { signedIn: !!user, hca },
    lockedPrefill: [...prefillAnswers(view.def, respondent, {}).locked],
    missingScopes: user ? needed.filter((s) => !granted.has(s)) : [],
    scopeLabels: HCA_KEYS.filter((k) => needed.includes(k.scope)).map((k) => k.label),
    sent: sent ? sentSummary(sent, form, !gate) : null,
    draft: draft && form.settings.saveDrafts ? { id: draft.id, answers: draft.answers, updatedAt: draft.updatedAt } : null,
    turnstileSiteKey: form.settings.captcha && env.turnstile.secret ? env.turnstile.siteKey : "",
    turnstileScriptUrl: env.turnstile.scriptUrl,
    appName: env.appName,
  };
});
