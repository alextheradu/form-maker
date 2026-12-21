import { and, eq, isNull } from "drizzle-orm";
import { formMembers, type User } from "../db/schema";

/** Collaborators can be invited by email before they ever sign in; attach those invites now. */
export async function linkPendingMemberships(user: User) {
  if (!user.email) return;
  await db
    .update(formMembers)
    .set({ userId: user.id })
    .where(and(eq(formMembers.email, user.email.toLowerCase()), isNull(formMembers.userId)));
}
