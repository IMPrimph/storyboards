import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import type { Project } from "@/lib/domain/types";
import { frameBuffer } from "./frames";

const FONT_PATH = join(process.cwd(), "assets", "fonts", "NotoSansDevanagari.ttf");

/** Renders the storyboard to a handoff PDF: one row per panel (frame + annotations). */
export async function buildPdf(project: Project): Promise<Buffer> {
  const panels = project.storyboard?.panels ?? [];
  const b = project.brief;

  // Normalise each frame to a PNG buffer (handles svg/jpg/png uniformly for pdfkit).
  const pngs = await Promise.all(
    panels.map(async (p) => {
      if (!p.imageUrl) return null;
      try {
        // Downscale for embedding — the on-page width is ~120pt, so 400px is plenty.
        return await sharp(await frameBuffer(p.imageUrl))
          .resize({ width: 400, withoutEnlargement: true })
          .png()
          .toBuffer();
      } catch {
        return null;
      }
    }),
  );

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Use the embedded Unicode font for everything (covers Devanagari + Latin),
    // which also avoids pdfkit's standard-font (.afm) loading.
    const FONT = "body";
    if (existsSync(FONT_PATH)) doc.registerFont(FONT, readFileSync(FONT_PATH));
    else doc.registerFont(FONT, "Helvetica");
    doc.font(FONT);

    const left = doc.page.margins.left;
    const pageBottom = doc.page.height - doc.page.margins.bottom;
    const imgW = 120;
    const imgH = imgW * (16 / 9);
    const textX = left + imgW + 16;
    const textW = doc.page.width - textX - doc.page.margins.right;

    // Header
    doc.fontSize(20).fillColor("#111").text(project.title);
    if (b) {
      doc
        .moveDown(0.3)
        .fontSize(10)
        .fillColor("#666")
        .text(
          `${b.adType} · ${b.aspectRatio}${b.durationSeconds ? ` · ${b.durationSeconds}s` : ""} · ${b.languages.join(", ")} — ${b.keyMessage}`,
        );
    }
    doc.moveDown(1);

    panels.forEach((p, i) => {
      const meta = [
        `Panel ${p.index + 1}   ·   ${p.shotType}   ·   ${p.cameraNote}`,
        p.action,
        p.dialogueOrVO ? `VO: ${p.dialogueOrVO}` : "",
        p.onScreenText ? `On-screen: ${p.onScreenText}` : "",
        `${p.durationSeconds}s → ${p.transitionToNext}${p.sfxCue ? `   ·   SFX: ${p.sfxCue}` : ""}`,
        p.layoutAnnotations.length ? `Layout: ${p.layoutAnnotations.join(" · ")}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      doc.fontSize(10).fillColor("#111");
      const textH = doc.heightOfString(meta, { width: textW });
      const rowH = Math.max(imgH, textH);
      if (doc.y + rowH > pageBottom) doc.addPage();

      const top = doc.y;
      const png = pngs[i];
      if (png) {
        try {
          doc.image(png, left, top, { fit: [imgW, imgH] });
        } catch {
          /* skip broken frame */
        }
      }
      doc.fontSize(10).fillColor("#111").text(meta, textX, top, { width: textW });
      doc.y = top + rowH + 16;
    });

    if (b && b.finishingChecklist.length) {
      doc.addPage();
      doc.fontSize(15).fillColor("#111").text("Finishing checklist (for editors)");
      doc.moveDown(0.5).fontSize(10).fillColor("#333");
      b.finishingChecklist.forEach((c) => doc.text(`•  ${c}`));
    }

    doc.end();
  });
}
