import { getRepository } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const project = await getRepository().get(id);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(project);
}
