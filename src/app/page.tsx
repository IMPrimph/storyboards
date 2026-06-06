import Link from "next/link";
import { getRepository } from "@/lib/repo";
import type { StageId } from "@/lib/domain/types";
import { STAGE_LABELS } from "@/lib/ui/labels";
import { TopBar } from "@/components/TopBar";

export const dynamic = "force-dynamic";

function StageChip({ stage }: { stage: StageId }) {
  const done = stage === "export";
  return (
    <span
      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-caption font-medium ${
        done
          ? "border-success-border bg-success-50 text-success-700"
          : "border-line bg-inset text-ink-soft"
      }`}
    >
      {done ? "Ready" : STAGE_LABELS[stage]}
    </span>
  );
}

export default async function Home() {
  const projects = await getRepository().list();

  return (
    <>
      <TopBar
        right={
          <Link
            href="/chat"
            className="rounded-md bg-accent-600 px-3.5 py-2 text-label font-medium text-on-accent shadow-xs transition hover:bg-accent-700"
          >
            New ad
          </Link>
        }
      />
      <main className="mx-auto w-full max-w-4xl px-6 py-12">
        <h1 className="text-h1 font-semibold text-ink">Your ads</h1>
        <p className="mt-1.5 text-body text-ink-soft">
          Turn an idea into a briefable storyboard — the copilot drafts every
          step, you just review.
        </p>

        {projects.length === 0 ? (
          <Link
            href="/chat"
            className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface p-16 text-center transition hover:border-accent-300 hover:bg-accent-50/40"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-50 text-xl">
              🎬
            </span>
            <span className="mt-4 text-cardtitle font-semibold text-ink">
              Start your first ad
            </span>
            <span className="mt-1 text-body text-ink-soft">
              Describe an idea in a line — we’ll take it to a storyboard.
            </span>
          </Link>
        ) : (
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}`}
                className="group rounded-lg border border-line bg-surface p-5 shadow-xs transition hover:border-line-strong hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="line-clamp-2 text-cardtitle font-semibold text-ink transition group-hover:text-accent-700">
                    {p.title}
                  </h2>
                  <StageChip stage={p.currentStage} />
                </div>
                <p className="mt-3 text-caption text-ink-mute">
                  {new Date(p.createdAt).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
