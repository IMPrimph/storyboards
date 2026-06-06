import { slug } from "@/lib/export/frames";
import { buildGrid } from "@/lib/export/grid";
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

  const urls = (project.storyboard?.panels ?? [])
    .map((p) => p.imageUrl)
    .filter((u): u is string => !!u);
  if (!urls.length) {
    return Response.json({ error: "no frames to export" }, { status: 400 });
  }

  try {
    const png = await buildGrid(urls);
    return new Response(new Uint8Array(png), {
      headers: {
        "content-type": "image/png",
        "content-disposition": `attachment; filename="${slug(project.title)}-grid.png"`,
      },
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
