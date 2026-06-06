import { getProvider } from "@/lib/ai";
import { handleChatMessage } from "@/lib/chat/orchestrator";
import { getJobStore, startWorker } from "@/lib/jobs";
import { getRepository } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Continues a chat: one message → reply (+ possibly an enqueued image job). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const repo = getRepository();
  const project = await repo.get(id);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });

  try {
    const body = await req.json();
    const text = String(body.text ?? "").trim();
    if (!text) return Response.json({ error: "text is required" }, { status: 400 });

    const result = await handleChatMessage(project, text, getProvider());
    await repo.save(result.project);

    let jobId: string | undefined;
    if (result.job) {
      const job = await getJobStore().enqueue({
        projectId: id,
        kind: "stage",
        payload: result.job as unknown as Record<string, unknown>,
      });
      startWorker();
      jobId = job.id;
    }
    return Response.json({ project: result.project, jobId });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
