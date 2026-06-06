import { slug } from "@/lib/export/frames";
import { buildPdf } from "@/lib/export/pdf";
import { getRepository } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const project = await getRepository().get(id);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });
  if (!project.storyboard?.panels.length) {
    return Response.json({ error: "no storyboard to export" }, { status: 400 });
  }

  try {
    const pdf = await buildPdf(project);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${slug(project.title)}-storyboard.pdf"`,
      },
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
