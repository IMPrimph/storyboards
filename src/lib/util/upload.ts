import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { newId } from "./id";

const UPLOAD_DIR = join(process.cwd(), "public", "uploads");

/** Saves an uploaded file under public/uploads and returns its served URL path. */
export async function saveUploadedFile(file: File): Promise<string> {
  const buf = Buffer.from(await file.arrayBuffer());
  const rawExt = (file.name.split(".").pop() || "png").toLowerCase();
  const ext = rawExt.replace(/[^a-z0-9]/g, "") || "png";
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${newId()}.${ext}`;
  await writeFile(join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}
