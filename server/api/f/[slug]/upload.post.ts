// Upload for a file, signature or voice question. The file stays unattached until the response is sent.
import { allFields } from "../../../../shared/forms/logic";
import { isUpload } from "../../../../shared/forms/fields";

function accepts(accept: string | undefined, name: string, mime: string) {
  const rules = (accept ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!rules.length) return true;
  const ext = name.includes(".") ? `.${name.split(".").pop()!.toLowerCase()}` : "";
  return rules.some((r) => (r.startsWith(".") ? r === ext : r.endsWith("/*") ? mime.startsWith(r.slice(0, -1)) : r === mime));
}

export default defineEventHandler(async (event) => {
  rateLimit(event, "upload", 30, 60);
  const row = await formBySlug(getRouterParam(event, "slug") ?? "");
  if (!row) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  const { form, version } = row;
  const user = await getUser(event);
  const role = await formRole(user, form);
  const preview = getQuery(event).preview === "1" && atLeast(role, "viewer");
  const view = viewOf(form, version, preview);
  if (!view) throw createError({ statusCode: 404, statusMessage: "Form not found" });
  if (await gateFor(event, form, user, { preview, def: view.def })) throw createError({ statusCode: 403, statusMessage: "You can't fill this in right now" });
  const tokenHash = user ? null : tokenHashOf(event, form.id);
  if (!user && !tokenHash) throw createError({ statusCode: 400, statusMessage: "Reload the page and try again" });

  const maxBytes = env.maxUploadMb * 1024 * 1024;
  const declared = Number(getHeader(event, "content-length") ?? 0);
  if (declared > maxBytes + 64 * 1024) throw createError({ statusCode: 413, statusMessage: `Files can be at most ${env.maxUploadMb} MB` });

  const parts = await readMultipartFormData(event);
  const file = parts?.find((p) => p.name === "file" && p.filename);
  const fieldId = parts?.find((p) => p.name === "fieldId")?.data.toString("utf8");
  const field = allFields(view.def).find((f) => f.id === fieldId);
  if (!file || !field || !isUpload(field.type)) throw createError({ statusCode: 400, statusMessage: "Upload a file for one of the questions" });

  const limit = Math.min(maxBytes, (field.type === "signature" ? 2 : (field.maxSizeMb ?? 10)) * 1024 * 1024);
  if (file.data.length > limit) throw createError({ statusCode: 413, statusMessage: `That file is too big (max ${Math.round(limit / 1024 / 1024)} MB)` });
  if (!file.data.length) throw createError({ statusCode: 400, statusMessage: "That file is empty" });
  const mime = sniffMime(file.data, (file.type ?? "").split(";")[0]!.trim());
  if (field.type === "signature" && mime !== "image/png") throw createError({ statusCode: 400, statusMessage: "Signatures must be PNG" });
  if (field.type === "audio" && !/^(audio|video)\/(webm|mp4|ogg|mpeg|wav|x-m4a)$/.test(mime)) throw createError({ statusCode: 400, statusMessage: "Recordings must be audio" });
  if (field.type === "file" && !accepts(field.accept, file.filename!, mime)) throw createError({ statusCode: 400, statusMessage: "That kind of file isn't accepted here" });

  const stored = await storeFile({ formId: form.id, kind: "answer", uploaderId: user?.id ?? null, tokenHash, name: file.filename!, mime, data: file.data });
  return fileRef(stored);
});
