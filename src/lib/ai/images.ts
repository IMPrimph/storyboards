import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Resolves an image reference (data URL, /public path, or http) to mime + base64. */
export async function resolveImageBytes(
  url: string,
): Promise<{ mimeType: string; base64: string }> {
  if (url.startsWith("data:")) {
    const comma = url.indexOf(",");
    if (comma === -1) throw new Error("malformed data URL reference");
    const meta = url.slice(5, comma); // e.g. "image/png;base64" or "image/svg+xml;utf8"
    const payload = url.slice(comma + 1);
    const mimeType = meta.split(";")[0] || "image/png";
    const base64 = /;base64/i.test(meta)
      ? payload
      : Buffer.from(decodeURIComponent(payload)).toString("base64");
    return { mimeType, base64 };
  }
  if (url.startsWith("/")) {
    const buf = await readFile(join(process.cwd(), "public", url));
    const mimeType =
      url.endsWith(".jpg") || url.endsWith(".jpeg")
        ? "image/jpeg"
        : url.endsWith(".webp")
          ? "image/webp"
          : "image/png";
    return { mimeType, base64: buf.toString("base64") };
  }
  if (url.startsWith("http")) {
    const r = await fetch(url);
    const buf = Buffer.from(await r.arrayBuffer());
    return {
      mimeType: r.headers.get("content-type") || "image/png",
      base64: buf.toString("base64"),
    };
  }
  throw new Error(`cannot resolve image reference: ${url.slice(0, 40)}`);
}

/** Returns a data: URL for any supported image reference (for vision APIs). */
export async function resolveToDataUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const { mimeType, base64 } = await resolveImageBytes(url);
  return `data:${mimeType};base64,${base64}`;
}
