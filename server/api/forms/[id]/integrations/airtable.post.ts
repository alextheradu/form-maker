// Lists bases, or one base's tables, for the Integrate tab and the record picker's settings. Uses a token that was
// just pasted, or the saved one of an existing integration.
import { and, eq } from "drizzle-orm";
import { integrations } from "../../../../db/schema";

type Tables = { tables: { id: string; name: string; fields: { id: string; name: string; type: string }[] }[] };
/** Airtable works these out itself, so nothing can be written to them. */
const COMPUTED = new Set(["formula", "rollup", "count", "lookup", "multipleLookupValues", "createdTime", "lastModifiedTime", "createdBy", "lastModifiedBy", "autoNumber", "button", "externalSyncSource", "aiText"]);

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "editor");
  rateLimit(event, "airtable", 60, 60);
  const body = (await readBody<{ token?: string; integrationId?: string; baseId?: string }>(event)) ?? {};
  let token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token && isUuid(body.integrationId)) {
    const [row] = await db
      .select()
      .from(integrations)
      .where(and(eq(integrations.id, body.integrationId), eq(integrations.formId, form.id), eq(integrations.type, "airtable")))
      .limit(1);
    if (row) token = unseal(row.secret);
  }
  if (!token) throw createError({ statusCode: 400, statusMessage: "Paste an Airtable token" });
  try {
    if (body.baseId) {
      if (!/^app[A-Za-z0-9]{8,24}$/.test(body.baseId)) throw new Error("Pick a base");
      const { tables } = await airtable<Tables>(token, `/meta/bases/${body.baseId}/tables`);
      return { tables: tables.map((t) => ({ id: t.id, name: t.name, fields: t.fields.map((f) => ({ id: f.id, name: f.name, type: f.type, computed: COMPUTED.has(f.type) })) })) };
    }
    const { bases } = await airtable<{ bases: { id: string; name: string }[] }>(token, "/meta/bases");
    return { bases: bases.map((b) => ({ id: b.id, name: b.name })) };
  } catch (e) {
    throw createError({ statusCode: 400, statusMessage: (e as Error).message });
  }
});
