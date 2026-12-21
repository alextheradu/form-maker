// Requests can arrive while the database is still migrating on first boot; hold them until it's ready.
export default defineEventHandler(async () => {
  await dbReady();
});
