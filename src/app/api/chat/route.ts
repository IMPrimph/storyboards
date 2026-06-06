import { getProvider } from "@/lib/ai";
import { handleChatMessage } from "@/lib/chat/orchestrator";
import { type ProductRef, Project } from "@/lib/domain/types";
import { getJobStore, startWorker } from "@/lib/jobs";
import { getRepository } from "@/lib/repo";
import { newId } from "@/lib/util/id";
import { saveUploadedFile } from "@/lib/util/upload";

export const dynamic = "force-dynamic";

function deriveTitle(text: string): string {
  const t = text.trim().split("\n")[0].split(/\s+/).slice(0, 8).join(" ");
  return t.length ? t : "New chat";
}

/** Starts a new chat project from the first message (+ optional product / inspiration images). */
export async function POST(req: Request) {
  try {
    const ct = req.headers.get("content-type") || "";
    let text = "";
    const products: ProductRef[] = [];
    const referenceImages: string[] = [];

    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      text = String(form.get("text") ?? "").trim();
      for (const f of form.getAll("products")) {
        if (f instanceof File && f.size > 0) {
          products.push({
            id: newId(),
            name: f.name.replace(/\.[^.]+$/, "") || "Product",
            imageUrls: [await saveUploadedFile(f)],
          });
        }
      }
      for (const f of form.getAll("references")) {
        if (f instanceof File && f.size > 0) {
          referenceImages.push(await saveUploadedFile(f));
        }
      }
    } else {
      const body = await req.json();
      text = String(body.text ?? "").trim();
    }

    const hasMedia = products.length > 0 || referenceImages.length > 0;
    if (!text && !hasMedia) {
      return Response.json({ error: "text is required" }, { status: 400 });
    }
    if (!text) text = "Create an ad featuring the attached image(s).";

    const project = Project.parse({
      id: newId(),
      title: deriveTitle(text),
      createdAt: new Date().toISOString(),
      rawInput: "",
      currentStage: "intake",
      products,
      referenceImages,
    });

    const result = await handleChatMessage(project, text, getProvider());
    await getRepository().create(result.project);

    let jobId: string | undefined;
    if (result.job) {
      const job = await getJobStore().enqueue({
        projectId: result.project.id,
        kind: "stage",
        payload: result.job as unknown as Record<string, unknown>,
      });
      startWorker();
      jobId = job.id;
    }
    return Response.json({ project: result.project, jobId }, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
