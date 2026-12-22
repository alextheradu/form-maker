// Who's asking, and what they may do. Sessions come from nuxt-auth-utils (sealed cookies).

import type { H3Event } from "h3";
import { and, eq, or } from "drizzle-orm";
import { formMembers, forms, users, type Form, type User } from "../db/schema";
import { ROLE_RANK, type FormRole, type Respondent } from "../../shared/forms/types";

/** The signed-in user's row, or null. Cached per request. */
export async function getUser(event: H3Event): Promise<User | null> {
  if (event.context.userLoaded) return event.context.user ?? null;
  event.context.userLoaded = true;
  const session = await getUserSession(event);
  const id = session.user?.id;
  if (!id) return null;
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  event.context.user = user ?? null;
  return user ?? null;
}

export async function requireUser(event: H3Event): Promise<User> {
  const user = await getUser(event);
  if (!user) throw createError({ statusCode: 401, statusMessage: "Sign in first" });
  return user;
}

const ids = (u: Pick<User, "email" | "slackId">) => [u.email?.toLowerCase(), u.slackId?.toLowerCase()].filter((x): x is string => !!x);

export function isAdmin(user: Pick<User, "email" | "slackId"> | null) {
  return !!user && ids(user).some((x) => env.adminIds.includes(x));
}

export function canCreateForms(user: Pick<User, "email" | "slackId"> | null) {
  if (!user) return false;
  if (isAdmin(user)) return true;
  const allowed = env.allowedCreators;
  return !allowed.length || ids(user).some((x) => allowed.includes(x));
}

/** This user's role on a form, or null. Admins act as owners. */
export async function formRole(user: User | null, form: Pick<Form, "id" | "ownerId">): Promise<FormRole | null> {
  if (!user) return null;
  if (form.ownerId === user.id || isAdmin(user)) return "owner";
  const conds = [eq(formMembers.userId, user.id)];
  if (user.email) conds.push(eq(formMembers.email, user.email.toLowerCase()));
  const rows = await db
    .select({ role: formMembers.role })
    .from(formMembers)
    .where(and(eq(formMembers.formId, form.id), or(...conds)));
  let best: FormRole | null = null;
  for (const r of rows) if (!best || ROLE_RANK[r.role] > ROLE_RANK[best]) best = r.role;
  return best;
}

export const atLeast = (role: FormRole | null, min: FormRole) => !!role && ROLE_RANK[role] >= ROLE_RANK[min];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Loads a form and checks the caller's role. 404s rather than 403s so form ids don't leak. */
export async function requireForm(event: H3Event, min: FormRole): Promise<{ user: User; form: Form; role: FormRole }> {
  const user = await requireUser(event);
  const id = getRouterParam(event, "id");
  if (!isUuid(id)) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const [form] = await db.select().from(forms).where(eq(forms.id, id)).limit(1);
  if (!form) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const role = await formRole(user, form);
  if (!role) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  if (!atLeast(role, min)) throw createError({ statusCode: 403, statusMessage: `You need ${min} access for that` });
  return { user, form, role };
}

/** The person filling in a form, as rules, formulas and prefill see them. */
export function respondentOf(user: User | null): Respondent {
  if (!user) return { signedIn: false, hca: {} };
  const idn = user.identity ?? {};
  const a = idn.address;
  const addr = a ? [a.line1, a.line2, a.city, [a.state, a.postal].filter(Boolean).join(" "), a.country].filter(Boolean).join(", ") : undefined;
  const hca: Respondent["hca"] = {
    hca_id: user.hcaId,
    name: user.name ?? undefined,
    first_name: idn.firstName,
    last_name: idn.lastName,
    email: user.email ?? undefined,
    slack_id: user.slackId ?? undefined,
    verification_status: user.verificationStatus ?? undefined,
    ysws_eligible: user.yswsEligible === null ? undefined : user.yswsEligible ? "yes" : "no",
    phone: idn.phone,
    birthday: idn.birthday,
    address: addr,
    addressValue: a,
  };
  for (const k of Object.keys(hca) as (keyof typeof hca)[]) if (hca[k] === undefined || hca[k] === null) delete hca[k];
  return { signedIn: true, hca };
}

/** A path on this site to send someone back to after signing in. Anything else becomes "/". */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  // Long enough for an AI app's sign-in request, short enough to fit in a cookie.
  return next.length <= 2800 ? next : "/";
}
