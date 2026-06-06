import { getJobStore } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const job = await getJobStore().get(id);
  if (!job) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(job);
}
