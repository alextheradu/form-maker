// Links from before the tabs were reorganized (Slack messages and bookmarks point at them).
const MOVED: Record<string, { tab?: string; to: string }> = { responses: { to: "results" }, summary: { to: "results", tab: "summary" }, analytics: { to: "results", tab: "analytics" }, design: { to: "edit" } };

export default defineNuxtRouteMiddleware((to) => {
  const m = /^\/forms\/([0-9a-f-]{36})(?:\/([a-z]+))?\/?$/.exec(to.path);
  if (!m) return;
  if (!m[2]) return navigateTo(`/forms/${m[1]}/edit`, { replace: true });
  const target = MOVED[m[2]];
  if (target) return navigateTo({ path: `/forms/${m[1]}/${target.to}`, query: { ...to.query, ...(target.tab ? { tab: target.tab } : {}) } }, { replace: true });
});
