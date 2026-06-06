import Link from "next/link";
import { notFound } from "next/navigation";
import { getRepository } from "@/lib/repo";
import { TopBar } from "@/components/TopBar";
import { ZoomableImage } from "@/components/ZoomableImage";

export const dynamic = "force-dynamic";

export default async function ExportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getRepository().get(id);
  if (!project) notFound();

  const b = project.brief;
  const panels = project.storyboard?.panels ?? [];

  return (
    <>
      <TopBar
        title={project.title}
        right={
          <Link
            href={`/projects/${project.id}`}
            className="rounded-md border border-line-strong bg-surface px-3.5 py-1.5 text-label font-medium text-ink-soft transition hover:bg-subtle hover:text-ink"
          >
            ← Workspace
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-4xl px-6 py-12">
        <h1 className="text-h1 font-semibold text-ink">{project.title}</h1>
        {b && (
          <p className="mt-1.5 text-body text-ink-soft">
            {b.adType} · {b.aspectRatio}
            {b.durationSeconds ? ` · ${b.durationSeconds}s` : ""} ·{" "}
            {b.languages.join(", ")} — {b.keyMessage}
          </p>
        )}

        {panels.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={`/api/projects/${project.id}/export/pdf`}
              className="rounded-md bg-accent-600 px-4 py-2 text-label font-medium text-on-accent shadow-xs transition hover:bg-accent-700"
            >
              ⬇ Download PDF deck
            </a>
            <a
              href={`/api/projects/${project.id}/export/grid`}
              className="rounded-md border border-line-strong bg-surface px-4 py-2 text-label font-medium text-ink-soft transition hover:bg-subtle hover:text-ink"
            >
              ⬇ Download contact-sheet grid (PNG)
            </a>
          </div>
        )}

        <h2 className="mt-10 text-overline font-semibold uppercase text-ink-mute">
          Storyboard · {panels.length} panels
        </h2>
        <div className="mt-4 space-y-4">
          {panels.map((p) => (
            <div
              key={p.id}
              className="flex gap-5 rounded-lg border border-line bg-surface p-4 shadow-xs"
            >
              {p.imageUrl && (
                <ZoomableImage
                  src={p.imageUrl}
                  alt={`panel ${p.index + 1}`}
                  className="h-52 w-32 shrink-0 rounded-md border border-line bg-muted object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-cardtitle font-semibold text-ink">
                    Panel {p.index + 1}
                  </span>
                  <span className="rounded-full border border-line bg-inset px-2 py-0.5 text-caption text-ink-soft">
                    {p.shotType}
                  </span>
                  <span className="text-caption text-ink-mute">
                    {p.cameraNote}
                  </span>
                  <span className="ml-auto font-mono text-caption text-ink-mute">
                    {p.durationSeconds}s → {p.transitionToNext}
                  </span>
                </div>
                <p className="mt-2 text-body text-ink">{p.action}</p>
                {p.dialogueOrVO && (
                  <p className="mt-1 text-body italic text-ink-soft">
                    🎙 {p.dialogueOrVO}
                  </p>
                )}
                {p.onScreenText && (
                  <p className="mt-1 text-label text-ink-mute">
                    On-screen text: {p.onScreenText}
                  </p>
                )}
                {p.sfxCue && (
                  <p className="mt-1 text-label text-ink-mute">SFX: {p.sfxCue}</p>
                )}
                {p.layoutAnnotations.length > 0 && (
                  <p className="mt-1 text-label text-ink-mute">
                    Layout: {p.layoutAnnotations.join(" · ")}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {b && b.finishingChecklist.length > 0 && (
          <section className="mt-10">
            <h2 className="text-overline font-semibold uppercase text-ink-mute">
              Finishing checklist (for editors)
            </h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-body text-ink-soft">
              {b.finishingChecklist.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
            <p className="mt-3 text-caption text-ink-mute">
              These brand/finishing rules are intentionally left to the editing
              team — the storyboard captures layout intent, not pixel-perfect
              brand execution.
            </p>
          </section>
        )}
      </main>
    </>
  );
}
