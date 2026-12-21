// Hack Club Auth (auth.hackclub.com): OAuth 2 / OpenID Connect.

import { eq } from "drizzle-orm";
import { users, type Identity, type User } from "../db/schema";
import type { AddressValue } from "../../shared/forms/types";

export const BASE_SCOPES = ["openid", "profile", "email", "name", "slack_id", "verification_status"];
/** Extra scopes a form may ask for, when it prefills from them. */
export const EXTRA_SCOPES = ["address", "birthdate", "basic_info"];

export type HcaIdentity = {
  id: string;
  first_name?: string;
  last_name?: string;
  primary_email?: string;
  slack_id?: string;
  ysws_eligible?: boolean;
  verification_status?: "needs_submission" | "pending" | "verified" | "ineligible" | string;
  birthday?: string;
  phone_number?: string;
  addresses?: {
    id: string;
    first_name?: string;
    last_name?: string;
    line_1?: string;
    line_2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
    phone_number?: string;
    primary?: boolean;
  }[];
};

export function authorizeUrl(state: string, scopes: string[]) {
  const url = new URL(`${env.hca.baseUrl}/oauth/authorize`);
  url.searchParams.set("client_id", env.hca.clientId);
  url.searchParams.set("redirect_uri", `${env.baseUrl}/auth/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", [...new Set([...BASE_SCOPES, ...scopes])].join(" "));
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeCode(code: string) {
  return await $fetch<{ access_token: string; refresh_token?: string; scope?: string }>(`${env.hca.baseUrl}/oauth/token`, {
    method: "POST",
    body: {
      client_id: env.hca.clientId,
      client_secret: env.hca.clientSecret,
      redirect_uri: `${env.baseUrl}/auth/callback`,
      code,
      grant_type: "authorization_code",
    },
  });
}

export async function fetchIdentity(accessToken: string) {
  return await $fetch<{ identity: HcaIdentity; scopes?: string[] }>(`${env.hca.baseUrl}/api/v1/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

const toAddress = (a: NonNullable<HcaIdentity["addresses"]>[number]): AddressValue & { id: string; primary: boolean } => ({
  id: a.id,
  primary: !!a.primary,
  ...(a.line_1 ? { line1: a.line_1 } : {}),
  ...(a.line_2 ? { line2: a.line_2 } : {}),
  ...(a.city ? { city: a.city } : {}),
  ...(a.state ? { state: a.state } : {}),
  ...(a.postal_code ? { postal: a.postal_code } : {}),
  ...(a.country ? { country: a.country } : {}),
});

/** Creates or refreshes our row for this Hack Club identity. Keeps richer data from earlier sign-ins when a scope wasn't asked for this time. */
export async function upsertUser(identity: HcaIdentity, scopes: string[]): Promise<User> {
  const [existing] = await db.select().from(users).where(eq(users.hcaId, identity.id)).limit(1);
  const prev: Identity = existing?.identity ?? {};
  const addresses = identity.addresses?.map(toAddress);
  const primary = addresses?.find((a) => a.primary) ?? addresses?.[0];
  const next: Identity = {
    ...prev,
    ...(identity.first_name !== undefined ? { firstName: identity.first_name } : {}),
    ...(identity.last_name !== undefined ? { lastName: identity.last_name } : {}),
    ...(identity.phone_number ? { phone: identity.phone_number } : {}),
    ...(identity.birthday ? { birthday: identity.birthday } : {}),
    ...(addresses ? { addresses, address: primary ? (({ id: _id, primary: _p, ...rest }) => rest)(primary) : undefined } : {}),
  };
  const name = [identity.first_name, identity.last_name].filter(Boolean).join(" ") || existing?.name || null;
  const fields = {
    email: identity.primary_email?.toLowerCase() ?? existing?.email ?? null,
    name,
    slackId: identity.slack_id ?? existing?.slackId ?? null,
    verificationStatus: identity.verification_status ?? existing?.verificationStatus ?? null,
    yswsEligible: identity.ysws_eligible ?? existing?.yswsEligible ?? null,
    identity: next,
    scopes: [...new Set([...(existing?.scopes ?? []), ...scopes])],
    lastSeenAt: new Date(),
  };
  const [row] = await db
    .insert(users)
    .values({ hcaId: identity.id, ...fields })
    .onConflictDoUpdate({ target: users.hcaId, set: fields })
    .returning();
  return row!;
}

export async function startSession(event: Parameters<typeof setUserSession>[0], user: User) {
  await setUserSession(event, {
    user: { id: user.id, hcaId: user.hcaId, name: user.name, email: user.email, slackId: user.slackId },
    loggedInAt: Date.now(),
  });
}
