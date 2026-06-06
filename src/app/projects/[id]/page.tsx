import { notFound } from "next/navigation";
import { getRepository } from "@/lib/repo";
import ChatWorkspace from "./ChatWorkspace";
import Workspace from "./Workspace";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const { view } = await searchParams;
  const project = await getRepository().get(id);
  if (!project) notFound();
  return view === "stepper" ? (
    <Workspace initial={project} />
  ) : (
    <ChatWorkspace initial={project} />
  );
}
