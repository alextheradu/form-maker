import { and, eq, isNotNull } from "drizzle-orm";
import { formMembers, users } from "../../../db/schema";

export default defineEventHandler(async (event) => {
  const { form, role, user } = await requireForm(event, "viewer");
  const members = await db
    .select({ email: formMembers.email, role: formMembers.role, userId: formMembers.userId, name: users.name, slackId: users.slackId })
    .from(formMembers)
    .leftJoin(users, and(isNotNull(formMembers.userId), eq(formMembers.userId, users.id)))
    .where(eq(formMembers.formId, form.id));
  const [owner] = form.ownerId ? await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, form.ownerId)).limit(1) : [];
  return {
    form: editorView(form),
    role,
    me: { id: user.id, name: user.name, email: user.email },
    owner: owner ?? null,
    members,
    counts: await responseCounts(form.id),
    versions: await latestVersions(form.id),
    url: `${env.baseUrl}/f/${form.slug}`,
    integrations: { slack: slackEnabled(), email: emailEnabled(), ai: !!env.ai.apiKey, captcha: !!(env.turnstile.siteKey && env.turnstile.secret) },
  };
});
