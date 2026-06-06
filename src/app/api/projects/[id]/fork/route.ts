import { STAGE_ORDER, type StageId } from "@/lib/domain/types";
import { forkProject } from "@/lib/pipeline/engine";
import { getRepository } from "@/lib/repo";

export const dynamic = "force-dynamic";

/** Forks a new project seeded with everything up to { atStage }. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const repo = getRepository();
  const source = await repo.get(id);
  if (!source) return Response.json({ error: "not found" }, { status: 404 });

  try {
    const body = await req.json();
    const atStage = body.atStage as StageId;
    if (!STAGE_ORDER.includes(atStage)) {
      return Response.json({ error: "invalid atStage" }, { status: 400 });
    }
    const fork = forkProject(source, atStage);
    await repo.create(fork);
    return Response.json({ project: fork }, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
