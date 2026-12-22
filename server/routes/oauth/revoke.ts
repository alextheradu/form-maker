export default defineEventHandler(async (event) => {
  if (openToAll(event)) return null;
  assertMethod(event, "POST");
  rateLimit(event, "oauth-revoke", 60, 60);
  await revoke((await readBody<{ token?: string }>(event).catch(() => null))?.token);
  return {};
});
