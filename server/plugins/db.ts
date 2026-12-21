export default defineNitroPlugin(async () => {
  if (process.env.NODE_ENV === "production") {
    const secret = process.env.NUXT_APP_SECRET ?? "";
    if (secret.length < 32) throw new Error("NUXT_APP_SECRET must be set to 32+ random characters (openssl rand -base64 32). It seals sign-in sessions.");
    if (!process.env.BASE_URL) console.warn("[config] BASE_URL isn't set; Hack Club sign-in redirects will point at http://localhost:3000.");
    if (!env.hca.clientId || !env.hca.clientSecret) console.warn("[config] HCA_CLIENT_ID / HCA_CLIENT_SECRET aren't set; nobody can sign in.");
  }
  await dbReady();
});
