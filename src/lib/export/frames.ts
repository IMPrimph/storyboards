import { resolveImageBytes } from "@/lib/ai/images";

/** Loads a frame image (data URL, /public path, or http) as a raw Buffer. */
export async function frameBuffer(imageUrl: string): Promise<Buffer> {
  const { base64 } = await resolveImageBytes(imageUrl);
  return Buffer.from(base64, "base64");
}

/** Filesystem-safe slug for download filenames. */
export function slug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "storyboard"
  );
}
