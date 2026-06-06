import sharp from "sharp";
import { frameBuffer } from "./frames";

const CELL_W = 480;
const GAP = 12;
const BG = { r: 244, g: 244, b: 246, alpha: 1 };

/**
 * Stitches all frames into a single shareable contact-sheet PNG.
 * Cell aspect is derived from the frames themselves (median), so the grid packs
 * tight regardless of whether the frames are portrait, square or landscape —
 * every frame stays fully visible (fit: contain), never cropped.
 */
export async function buildGrid(imageUrls: string[]): Promise<Buffer> {
  const urls = imageUrls.filter(Boolean);
  if (urls.length === 0) throw new Error("no frames to stitch");

  // Load frames, tolerating any that fail.
  const bufs = (
    await Promise.all(
      urls.map(async (u) => {
        try {
          return await frameBuffer(u);
        } catch {
          return null;
        }
      }),
    )
  ).filter((b): b is Buffer => b !== null);
  if (bufs.length === 0) throw new Error("no frames could be loaded");

  // Median aspect (height/width) of the actual frames → cell shape.
  const aspects = await Promise.all(
    bufs.map(async (b) => {
      try {
        const m = await sharp(b).metadata();
        return m.width && m.height ? m.height / m.width : 16 / 9;
      } catch {
        return 16 / 9;
      }
    }),
  );
  const sorted = [...aspects].sort((a, b) => a - b);
  const medianAspect = sorted[Math.floor(sorted.length / 2)] || 16 / 9;
  const cellH = Math.round(CELL_W * medianAspect);

  const cells = (
    await Promise.all(
      bufs.map(async (b) => {
        try {
          return await sharp(b)
            .resize(CELL_W, cellH, { fit: "contain", background: BG })
            .png()
            .toBuffer();
        } catch {
          return null;
        }
      }),
    )
  ).filter((c): c is Buffer => c !== null);
  if (cells.length === 0) throw new Error("no frames could be rendered");

  const cols = Math.ceil(Math.sqrt(cells.length));
  const rows = Math.ceil(cells.length / cols);
  const width = cols * CELL_W + (cols + 1) * GAP;
  const height = rows * cellH + (rows + 1) * GAP;

  const composite = cells.map((input, i) => ({
    input,
    left: GAP + (i % cols) * (CELL_W + GAP),
    top: GAP + Math.floor(i / cols) * (cellH + GAP),
  }));

  return sharp({
    create: { width, height, channels: 3, background: BG },
  })
    .composite(composite)
    .png()
    .toBuffer();
}
