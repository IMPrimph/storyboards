import { getJobStore, startWorker } from "@/lib/jobs";
import { getRepository } from "@/lib/repo";

export const dynamic = "force-dynamic";

const ASYNC_ACTIONS = [
  "run",
  "regenerate",
  "continue",
  "regenerate-panel",
  "edit-panel",
  "lock-panel",
  "regenerate-concept",
  "regenerate-beat",
  "regenerate-character",
];

/**
 * Workspace workhorse. Body: { action, instruction?, conceptId?, panelId? }
 *  - select-concept : applied synchronously, returns { project }
 *  - everything else: enqueued as a job, returns { jobId } (poll /api/jobs/[id])
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const repo = getRepository();
  const project = await repo.get(id);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });

  const body = await req.json();

  if (body.action === "select-concept") {
    const updated = { ...project, selectedConceptId: String(body.conceptId) };
    await repo.save(updated);
    return Response.json({ project: updated });
  }

  if (!ASYNC_ACTIONS.includes(body.action)) {
    return Response.json({ error: "unknown action" }, { status: 400 });
  }

  const job = await getJobStore().enqueue({
    projectId: id,
    kind: "stage",
    payload: {
      action: body.action,
      instruction: body.instruction,
      panelId: body.panelId,
      conceptId: body.conceptId,
      beatIndex: body.beatIndex,
      characterId: body.characterId,
    },
  });
  startWorker();
  return Response.json({ jobId: job.id }, { status: 202 });
}
