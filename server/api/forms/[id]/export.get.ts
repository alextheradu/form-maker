// CSV or JSON of every response. ?format=json for JSON; ?status=accepted,rejected to filter.
import { csvRow } from "../../../../shared/forms/csv";
import { exportValue } from "../../../../shared/forms/fields";
import { RESPONSE_STATUSES, type ResponseStatus } from "../../../../shared/forms/types";

export default defineEventHandler(async (event) => {
  const { form } = await requireForm(event, "viewer");
  const q = getQuery(event);
  const statuses = String(q.status ?? "").split(",").filter((s) => (RESPONSE_STATUSES as readonly string[]).includes(s)) as ResponseStatus[];
  const { columns, rows, files } = await sheet(form.id, statuses);
  const base = `${form.slug}-responses-${new Date().toISOString().slice(0, 10)}`;
  if (q.format === "json") {
    setHeader(event, "content-disposition", `attachment; filename="${base}.json"`);
    return rows.map((r) => ({
      id: r.id,
      status: r.statusKey,
      submittedAt: r.submittedAt,
      name: r.name || null,
      email: r.email || null,
      slackId: r.slackId || null,
      score: r.score,
      reviewScore: r.reviewScore,
      durationSeconds: r.duration,
      urlParams: r.url,
      variables: r.variables,
      answers: Object.fromEntries(columns.filter((c) => r.answers[c.id] !== undefined).map((c) => [c.ref ?? c.id, exportValue(c, r.answers[c.id])])),
      files: Object.fromEntries(
        columns
          .filter((c) => (c.type === "file" || c.type === "signature") && Array.isArray(r.answers[c.id]))
          .map((c) => [c.ref ?? c.id, (r.answers[c.id] as string[]).map((id) => ({ id, name: files.get(id)?.name ?? null, url: `${env.baseUrl}/files/${id}/${encodeURIComponent(files.get(id)?.name ?? "file")}` }))]),
      ),
    }));
  }
  const header = ["Response ID", "Status", "Submitted", "Name", "Email", "Slack ID", "Quiz score", "Review score", ...columns.map((c) => c.label)];
  const lines = [csvRow(header)];
  for (const r of rows) {
    lines.push(
      csvRow([r.id, r.status, r.submittedAt ? new Date(r.submittedAt).toISOString() : "", r.name, r.email, r.slackId, r.score?.toString() ?? "", r.reviewScore?.toString() ?? "", ...r.cells]),
    );
  }
  setHeaders(event, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${base}.csv"` });
  return "\uFEFF" + lines.join("\r\n");
});
