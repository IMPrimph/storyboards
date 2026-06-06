import { getProvider } from "@/lib/ai";
import { type ProductRef, Project } from "@/lib/domain/types";
import { runStage } from "@/lib/pipeline/engine";
import { getRepository } from "@/lib/repo";
import { newId } from "@/lib/util/id";
import { saveUploadedFile } from "@/lib/util/upload";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getRepository().list());
}

function deriveTitle(input: string): string {
  const firstLine = input.trim().split("\n")[0];
  const t = firstLine.split(/\s+/).slice(0, 8).join(" ");
  return t.length ? t : "Untitled ad";
}

export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") || "";
    let rawInput = "";
    let title: string | undefined;
    let adTypeHint: string | undefined;
    let languageHint: string | undefined;
    let renderStyleHint: string | undefined;
    const products: ProductRef[] = [];
    const referenceImages: string[] = [];

    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      rawInput = String(form.get("rawInput") ?? "").trim();
      title = (form.get("title") as string | null)?.trim() || undefined;
      adTypeHint = (form.get("adType") as string | null) || undefined;
      for (const f of form.getAll("products")) {
        if (f instanceof File && f.size > 0) {
          const url = await saveUploadedFile(f);
          products.push({
            id: newId(),
            name: f.name.replace(/\.[^.]+$/, "") || "Product",
            imageUrls: [url],
          });
        }
      }
      for (const f of form.getAll("references")) {
        if (f instanceof File && f.size > 0) {
          referenceImages.push(await saveUploadedFile(f));
        }
      }
      languageHint = (form.get("language") as string | null) || undefined;
      renderStyleHint = (form.get("renderStyle") as string | null) || undefined;
    } else {
      const body = await req.json();
      rawInput = String(body.rawInput ?? "").trim();
      title = (body.title as string | undefined)?.trim();
      adTypeHint = body.adType as string | undefined;
      renderStyleHint = body.renderStyle as string | undefined;
    }

    if (!rawInput) {
      return Response.json({ error: "rawInput is required" }, { status: 400 });
    }

    const forcedAdType =
      adTypeHint === "static" || adTypeHint === "video" ? adTypeHint : undefined;
    const langMap: Record<string, ("hi" | "en")[]> = {
      hindi: ["hi"],
      english: ["en"],
      hinglish: ["hi", "en"],
    };
    const forcedLangs = languageHint ? langMap[languageHint] : undefined;
    const renderStyle =
      renderStyleHint === "illustrated" ? "illustrated" : "photoreal";

    let project = Project.parse({
      id: newId(),
      title: title || deriveTitle(rawInput),
      createdAt: new Date().toISOString(),
      rawInput,
      currentStage: "intake",
      products,
      referenceImages,
      renderStyle,
      ...(forcedAdType ? { adType: forcedAdType } : {}),
    });

    project = await runStage(project, getProvider());

    // Respect user-forced ad type / language over the inferred ones.
    if (forcedAdType && project.brief) {
      project = {
        ...project,
        adType: forcedAdType,
        brief: { ...project.brief, adType: forcedAdType },
      };
    }
    if (forcedLangs && project.brief) {
      project = {
        ...project,
        brief: { ...project.brief, languages: forcedLangs },
      };
    }

    await getRepository().create(project);
    return Response.json(project, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
