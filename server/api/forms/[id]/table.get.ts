import { RESPONSE_STATUSES, type ResponseStatus } from "../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  const st = String(getQuery(event).status ?? "");
  const statuses = st.split(",").filter((s) => (RESPONSE_STATUSES as readonly string[]).includes(s)) as ResponseStatus[];
  const { columns, rows } = await sheet(form.id, statuses);
  return {
    columns: columns.map((c) => ({ id: c.id, label: c.label, type: c.type, ref: c.ref ?? null })),
    rows: rows.map(({ answers: _a, ...r }) => r),
  };
});
