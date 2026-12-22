// The team correcting someone's answers. Only the questions sent are touched, each is checked like
// a normal answer (though any may be left empty), and what it said before is kept in the activity.
import { eq } from "drizzle-orm";
import { formVersions, responseEvents, responses, users } from "../../../../../db/schema";
import { displayAnswer, FIELDS, isCorrectable } from "../../../../../../shared/forms/fields";
import { allFields, walk } from "../../../../../../shared/forms/logic";
import { stripMarkdown } from "../../../../../../shared/forms/markdown";
import type { Answers } from "../../../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "editor");
  const r = await requireResponse(event, form);
  if (r.status === "draft") throw createError({ statusCode: 409, statusMessage: "They're still filling this in, so it can't be edited yet" });
  const body = await readBody<{ answers?: Record<string, unknown> }>(event);
  const [version] = await db.select().from(formVersions).where(eq(formVersions.id, r.versionId)).limit(1);
  if (!version) throw createError({ statusCode: 409, statusMessage: "The version of the form they filled in is gone" });

  const fields = new Map(allFields(version.definition).map((f) => [f.id, f]));
  const wanted: Answers = {};
  const errors: Record<string, string> = {};
  for (const [id, value] of Object.entries(body?.answers && typeof body.answers === "object" ? body.answers : {})) {
    const f = fields.get(id);
    if (!f || !isCorrectable(f.type)) throw createError({ statusCode: 400, statusMessage: "That answer can't be edited" });
    const checked = FIELDS[f.type].validate(value ?? null, f, {});
    if ("error" in checked) errors[id] = checked.error;
    else wanted[id] = checked.value;
  }
  if (Object.keys(errors).length) throw createError({ statusCode: 422, statusMessage: "Some answers need fixing", data: { errors } });

  const [person] = r.userId ? await db.select().from(users).where(eq(users.id, r.userId)).limit(1) : [];
  const saved = await db.transaction(async (tx) => {
    // Under a lock, so someone else's edit to another question isn't lost.
    const [now] = await tx.select().from(responses).where(eq(responses.id, r.id)).for("update");
    if (!now || now.versionId !== version.id) throw createError({ statusCode: 409, statusMessage: "They just changed this response themselves. Reload to see it." });
    const answers = { ...now.answers };
    const changes: { label: string; from: string; to: string }[] = [];
    let name = now.snapshot?.name;
    for (const [id, value] of Object.entries(wanted)) {
      const f = fields.get(id)!;
      const before = answers[id] ?? null;
      if (JSON.stringify(before) === JSON.stringify(value)) continue;
      if (value === null) delete answers[id];
      else answers[id] = value;
      changes.push({ label: stripMarkdown(f.label), from: displayAnswer(f, before), to: displayAnswer(f, value) });
      // Without an account, the name on the response came from this answer.
      if (!now.userId && typeof value === "string" && name && before === name) name = value;
    }
    if (!changes.length) return null;
    const { env } = walk(version.definition, answers, respondentOf(person ?? null), now.meta.url ?? {});
    const [u] = await tx
      .update(responses)
      .set({ answers, score: env.score, meta: { ...now.meta, variables: savedVariables(env.variables) }, ...(now.snapshot ? { snapshot: { ...now.snapshot, name: name ?? null } } : {}) })
      .where(eq(responses.id, r.id))
      .returning();
    await tx.insert(responseEvents).values({ responseId: r.id, actorId: user.id, kind: "edit", meta: { by: "team", changes } });
    return u!;
  });
  // Airtable rows and webhooks follow along. Nobody is messaged.
  if (saved) event.waitUntil(filesFor(r.id).then((files) => onSubmitted(form, version, saved, null, files, false)).catch((e) => console.error("[edit answers]", e)));
  return { ok: true, changed: !!saved };
});
