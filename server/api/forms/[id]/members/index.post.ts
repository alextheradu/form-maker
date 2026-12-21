// Add a collaborator by email or Slack ID. People who haven't signed in yet are matched by email when they do.
import { eq, or } from "drizzle-orm";
import { formMembers, users } from "../../../../db/schema";
import { MEMBER_ROLES, type MemberRole } from "../../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form, user } = await requireForm(event, "owner");
  const body = await readBody<{ who?: string; role?: string }>(event);
  const who = (body?.who ?? "").trim().toLowerCase();
  const role = (MEMBER_ROLES as readonly string[]).includes(body?.role ?? "") ? (body!.role as MemberRole) : null;
  if (!who || !role) throw createError({ statusCode: 400, statusMessage: "Give an email or Slack ID and a role" });
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who);
  const isSlack = /^u[a-z0-9]{6,12}$/.test(who);
  if (!isEmail && !isSlack) throw createError({ statusCode: 400, statusMessage: "That isn't an email or a Slack ID (like U0123ABCD)" });
  const [found] = await db
    .select()
    .from(users)
    .where(isEmail ? eq(users.email, who) : or(eq(users.slackId, who.toUpperCase()), eq(users.slackId, who)))
    .limit(1);
  if (!isEmail && !found) throw createError({ statusCode: 404, statusMessage: "Nobody with that Slack ID has signed in here yet. Use their email instead." });
  const email = found?.email ?? who;
  if (found?.id === form.ownerId) throw createError({ statusCode: 400, statusMessage: "They already own this form" });
  await db
    .insert(formMembers)
    .values({ formId: form.id, email, userId: found?.id ?? null, role, addedBy: user.id })
    .onConflictDoUpdate({ target: [formMembers.formId, formMembers.email], set: { role, userId: found?.id ?? null } });
  return { ok: true, member: { email, role, userId: found?.id ?? null, name: found?.name ?? null, slackId: found?.slackId ?? null } };
});
