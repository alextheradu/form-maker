export type Me = {
  user: { id: string; name: string | null; email: string | null; slackId: string | null; verificationStatus: string | null } | null;
  ai: { ready: boolean; own: boolean; asked: boolean };
  canCreate: boolean;
  isAdmin: boolean;
};
export type Meta = { appName: string; ai: { name: string; keyUrl: string }; slack: boolean; email: boolean; captcha: boolean; maxUploadMb: number; hcaConfigured: boolean; devLogin: boolean };

export function useMe() {
  const me = useState<Me | null>("me", () => null);
  const load = async (force = false) => {
    if (me.value && !force) return me.value;
    me.value = await $fetch<Me>("/api/me", { headers: useRequestHeaders(["cookie"]) as HeadersInit });
    return me.value;
  };
  return { me, load };
}

export function useMeta() {
  const meta = useState<Meta | null>("meta", () => null);
  const load = async () => {
    if (meta.value) return meta.value;
    meta.value = await $fetch<Meta>("/api/meta");
    return meta.value;
  };
  return { meta, load };
}

export function loginUrl(next: string, scopes: string[] = []) {
  return `/auth/login?next=${encodeURIComponent(next)}${scopes.length ? `&scopes=${scopes.join(",")}` : ""}`;
}

export async function logout() {
  await $fetch("/auth/logout", { method: "POST" });
  useState("me").value = null;
  await navigateTo("/login", { external: true });
}
