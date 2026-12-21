// Local development only (DEV_LOGIN=1, never in production): sign in as a made-up Hack Clubber.
// ?as=<name> picks who; the same name always gets the same account.
export default defineEventHandler(async (event) => {
  if (!env.devLogin) throw createError({ statusCode: 404 });
  const q = getQuery(event);
  const next = safeNext(q.next);
  const as = typeof q.as === "string" && q.as.trim() ? q.as.trim().slice(0, 40) : null;
  if (!as) {
    setHeader(event, "content-type", "text/html; charset=utf-8");
    return `<!doctype html><meta name=viewport content="width=device-width"><title>Dev sign-in</title>
<body style="font:16px system-ui;max-width:420px;margin:15vh auto;padding:0 20px">
<h1>Dev sign-in</h1><p>DEV_LOGIN is on, so Hack Club Auth is skipped. Pick anyone:</p>
<form><input name=as placeholder="Name" value="Orpheus" style="font:inherit;padding:8px;width:100%;box-sizing:border-box">
<input type=hidden name=next value="${next.replace(/"/g, "&quot;")}"><p><button style="font:inherit;padding:8px 16px">Sign in</button></p></form></body>`;
  }
  const slug = as.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const [first, ...rest] = as.split(/\s+/);
  const user = await upsertUser(
    {
      id: `dev_${slug}`,
      first_name: first,
      last_name: rest.join(" ") || "Dino",
      primary_email: `${slug}@example.com`,
      slack_id: `U${slug.toUpperCase().slice(0, 9).padEnd(9, "0")}`,
      verification_status: "verified",
      ysws_eligible: true,
      birthday: "2009-04-01",
      phone_number: "+1 555 0100",
      addresses: [{ id: `addr_${slug}`, line_1: "15 Falls Rd", city: "Shelburne", state: "VT", postal_code: "05482", country: "US", primary: true }],
    },
    [...BASE_SCOPES, ...EXTRA_SCOPES],
  );
  await startSession(event, user);
  await linkPendingMemberships(user);
  return sendRedirect(event, next);
});
