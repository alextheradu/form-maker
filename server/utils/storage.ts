// File storage: in Postgres by default (so Orchard's database backups cover uploads), or any
// S3-compatible bucket when S3_* is set.

import { AwsClient } from "aws4fetch";
import { files, type FileRow } from "../db/schema";

let s3: AwsClient | null = null;
const s3Enabled = () => !!(env.s3.endpoint && env.s3.bucket && env.s3.accessKeyId && env.s3.secretAccessKey);
const client = () => (s3 ??= new AwsClient({ accessKeyId: env.s3.accessKeyId, secretAccessKey: env.s3.secretAccessKey, region: env.s3.region, service: "s3" }));
const objectUrl = (key: string) => `${env.s3.endpoint}/${env.s3.bucket}/${key}`;

export type NewFile = {
  formId: string | null;
  kind: "answer" | "asset";
  uploaderId: string | null;
  tokenHash: string | null;
  name: string;
  mime: string;
  data: Buffer;
};

export async function storeFile(f: NewFile): Promise<FileRow> {
  const name = cleanName(f.name);
  if (s3Enabled()) {
    const key = `${f.kind}/${f.formId ?? "shared"}/${crypto.randomUUID()}`;
    const res = await client().fetch(objectUrl(key), { method: "PUT", body: new Uint8Array(f.data), headers: { "content-type": f.mime } });
    if (!res.ok) throw createError({ statusCode: 502, statusMessage: `Storage rejected the upload (${res.status})` });
    const [row] = await db.insert(files).values({ ...f, name, size: f.data.length, data: null, storageKey: key }).returning();
    return row!;
  }
  const [row] = await db.insert(files).values({ ...f, name, size: f.data.length, storageKey: null }).returning();
  return row!;
}

export async function readFile(row: FileRow): Promise<Buffer> {
  if (row.data) return row.data;
  if (row.storageKey) {
    const res = await client().fetch(objectUrl(row.storageKey));
    if (!res.ok) throw createError({ statusCode: 502, statusMessage: "Couldn't fetch the file from storage" });
    return Buffer.from(await res.arrayBuffer());
  }
  throw createError({ statusCode: 404, statusMessage: "File missing" });
}

export function cleanName(name: string) {
  const n = name.replace(/[\\/\0\r\n"]/g, "_").replace(/\s+/g, " ").trim().slice(0, 180);
  return n || "file";
}

/** Sniff the real type from the first bytes for the formats we'd ever show inline. */
export function sniffMime(buf: Buffer, claimed: string): string {
  const b = buf;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.slice(0, 6).toString("ascii") === "GIF87a" || b.slice(0, 6).toString("ascii") === "GIF89a") return "image/gif";
  if (b.slice(0, 4).toString("ascii") === "RIFF" && b.slice(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (b.slice(0, 4).toString("ascii") === "%PDF") return "application/pdf";
  if (b.slice(0, 4).toString("ascii") === "wOF2") return "font/woff2";
  if (b.slice(0, 4).toString("ascii") === "wOFF") return "font/woff";
  if (b[0] === 0x00 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00) return "font/ttf";
  if (b.slice(0, 4).toString("ascii") === "OTTO") return "font/otf";
  const head = b.slice(0, 512).toString("utf8").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  // Anything else is served as a download, so the claimed type only matters for the file name.
  return /^[\w.+-]+\/[\w.+-]+$/.test(claimed) ? claimed : "application/octet-stream";
}

/** Types we let the browser render inline. Everything else is forced to download. SVG is excluded (scripts). */
export const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav", "font/woff2", "font/woff", "font/ttf", "font/otf"]);

export const fileRef = (f: Pick<FileRow, "id" | "name" | "size" | "mime">) => ({ id: f.id, name: f.name, size: f.size, mime: f.mime });
export const fileUrl = (f: Pick<FileRow, "id" | "name">) => `/files/${f.id}/${encodeURIComponent(f.name)}`;
