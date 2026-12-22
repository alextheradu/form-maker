// Bots on your other forms, so one doesn't have to be pasted again for every form.
import { and, desc, eq } from "drizzle-orm";
import { forms, integrations } from "../../db/schema";
import type { SlackConfig } from "../../../shared/integrations";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const rows = await db
    .select({ id: integrations.id, config: integrations.config, form: forms.title })
    .from(integrations)
    .innerJoin(forms, eq(forms.id, integrations.formId))
    .where(and(eq(forms.ownerId, user.id), eq(integrations.type, "slack")))
    .orderBy(desc(integrations.updatedAt));
  const seen = new Set<string>();
  return rows.flatMap((r) => {
    const { bot, team } = r.config as SlackConfig;
    if (seen.has(`${team}/${bot}`)) return [];
    seen.add(`${team}/${bot}`);
    return [{ id: r.id, bot, team, form: r.form }];
  });
});
