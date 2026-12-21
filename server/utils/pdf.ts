// A response as a PDF: the form's title, then each question and answer. Pictures and signatures are shown.

import { eq } from "drizzle-orm";
import type { H3Event } from "h3";
import PDFDocument from "pdfkit";
import { files, type FormVersion, type Response } from "../db/schema";
import { displayAnswer, isInput, isUpload } from "../../shared/forms/fields";
import { empty, interpolate, walk } from "../../shared/forms/logic";
import { stripMarkdown } from "../../shared/forms/markdown";

const MARGIN = 56;
const INK = "#18181b";
const MUTED = "#71717a";
const PICTURE_MAX = 5 * 1024 * 1024;

const font = async (name: string) => Buffer.from((await useStorage("assets:server").getItemRaw(`fonts/${name}.ttf`)) as Uint8Array);

async function pictures(ids: string[], rows: Map<string, typeof files.$inferSelect>): Promise<Buffer[]> {
  const out: Buffer[] = [];
  for (const id of ids) {
    const f = rows.get(id);
    if (!f || !/^image\/(png|jpeg|webp|gif)$/.test(f.mime) || f.size > PICTURE_MAX) continue;
    try {
      const { default: sharp } = await import("sharp");
      out.push(await sharp(await readFile(f), { limitInputPixels: 50_000_000 }).rotate().resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer());
    } catch {
      // Not a picture after all; its name is still listed.
    }
  }
  return out;
}

export async function responsePdf(version: FormVersion, r: Response, o: { forTeam: boolean }): Promise<Buffer> {
  const [regular, bold] = await Promise.all([font("Inter-Regular"), font("Inter-SemiBold")]);
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true, font: regular as unknown as string, info: { Title: version.title } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve) => doc.on("end", resolve));
  doc.registerFont("regular", regular);
  doc.registerFont("bold", bold);
  const width = doc.page.width - MARGIN * 2;
  const room = (need: number) => {
    if (doc.y + need > doc.page.height - MARGIN) doc.addPage();
  };

  const stored = new Map((await db.select().from(files).where(eq(files.responseId, r.id))).map((f) => [f.id, f]));
  const names = new Map([...stored].map(([id, f]) => [id, fileRef(f)]));
  const path = walk(version.definition, r.answers, { signedIn: false, hca: {} }, r.meta.url);
  // Rules that read a Hack Club account can't be replayed here; an answer that was given is always shown.
  const pages = version.definition.pages.map((p) => ({ page: p, fields: p.fields.filter((f) => isInput(f.type) && (o.forTeam || f.type !== "hidden") && !empty(r.answers[f.id])) })).filter((p) => p.fields.length);

  doc.font("bold").fontSize(20).fillColor(INK).text(version.title, { width });
  const who = [r.snapshot?.name, r.snapshot?.email].filter(Boolean).join(", ");
  const when = r.submittedAt ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(r.submittedAt) + " UTC" : "Not sent yet";
  doc.moveDown(0.4).font("regular").fontSize(10).fillColor(MUTED).text([who, when].filter(Boolean).join("  |  "), { width });
  doc.moveDown(1.2);

  for (const { page, fields } of pages) {
    if (page.title && pages.length > 1) {
      room(60);
      doc.font("bold").fontSize(13).fillColor(INK).text(stripMarkdown(interpolate(page.title, path.env)), { width }).moveDown(0.7);
    }
    for (const f of fields) {
      room(44);
      doc.font("regular").fontSize(9.5).fillColor(MUTED).text(stripMarkdown(interpolate(f.label, path.env)), { width }).moveDown(0.2);
      doc.fontSize(11).fillColor(INK).text(displayAnswer(f, r.answers[f.id], names), { width, lineGap: 2 });
      if (isUpload(f.type))
        for (const image of await pictures(r.answers[f.id] as string[], stored)) {
          const { width: w, height: h } = (doc as unknown as { openImage: (b: Buffer) => { width: number; height: number } }).openImage(image);
          const scale = Math.min(1, 260 / w, 200 / h);
          room(h * scale + 12);
          doc.moveDown(0.4).image(image, MARGIN, doc.y, { width: w * scale });
          doc.x = MARGIN;
        }
      doc.moveDown(0.9);
    }
  }

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count && count > 1; i++) {
    doc.switchToPage(i);
    // Writing below the margin would otherwise start a new page.
    doc.page.margins.bottom = 0;
    doc.font("regular").fontSize(8.5).fillColor(MUTED).text(`${i + 1} / ${count}`, MARGIN, doc.page.height - 36, { width, align: "right", lineBreak: false });
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}

export async function sendPdf(event: H3Event, version: FormVersion, r: Response, o: { forTeam: boolean }) {
  const pdf = await responsePdf(version, r, o);
  const name = cleanName(version.title);
  setHeaders(event, {
    "content-type": "application/pdf",
    "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf`,
    "cache-control": "private, no-store",
  });
  return pdf;
}
