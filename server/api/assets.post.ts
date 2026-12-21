// Images, PDFs and fonts for themes and blocks. Public once uploaded.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  rateLimit(event, "asset", 60, 60);
  const maxBytes = Math.min(env.maxUploadMb, 15) * 1024 * 1024;
  if (Number(getHeader(event, "content-length") ?? 0) > maxBytes + 64 * 1024) throw createError({ statusCode: 413, statusMessage: "That file is too big" });
  const parts = await readMultipartFormData(event);
  const file = parts?.find((p) => p.name === "file" && p.filename);
  if (!file || !file.data.length) throw createError({ statusCode: 400, statusMessage: "Choose a file" });
  if (file.data.length > maxBytes) throw createError({ statusCode: 413, statusMessage: "That file is too big" });
  const mime = sniffMime(file.data, file.type ?? "");
  if (!/^(image\/(png|jpeg|gif|webp)|application\/pdf|font\/(woff2?|ttf|otf))$/.test(mime)) throw createError({ statusCode: 400, statusMessage: "Use a PNG, JPEG, GIF or WebP image, a PDF or a font file" });
  const stored = await storeFile({ formId: null, kind: "asset", uploaderId: user.id, tokenHash: null, name: file.filename!, mime, data: file.data });
  return { ...fileRef(stored), url: fileUrl(stored) };
});
