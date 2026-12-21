// Pages for signed-in people. Sends everyone else to /login and back here afterwards.
export default defineNuxtRouteMiddleware(async (to) => {
  const { load } = useMe();
  const me = await load().catch(() => null);
  if (!me?.user) return navigateTo(`/login?next=${encodeURIComponent(to.fullPath)}`);
});
